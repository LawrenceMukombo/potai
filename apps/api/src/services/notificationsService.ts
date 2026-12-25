import { EventEmitter } from 'node:events';
import type { PoolClient } from 'pg';
import { query } from '../db.js';

export type NotificationCategory =
  | 'order'
  | 'bid'
  | 'offer'
  | 'verification'
  | 'security'
  | 'message'
  | 'property'
  | 'service'
  | 'saved_search'
  | 'system';

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface NotificationPayload {
  id: string;
  userId: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  body: string;
  linkHref: string | null;
  isRead: boolean;
  isArchived: boolean;
  createdAt: string;
}

/**
 * In-process real-time pub/sub bus for SSE notification streaming.
 * Emits events keyed by `user:<userId>` so connected browsers & APKs receive instant alerts.
 */
export const notificationBus = new EventEmitter();
notificationBus.setMaxListeners(500);

function categoryAllowedByPrefs(
  category: NotificationCategory,
  prefs: {
    orders_enabled: boolean;
    bids_offers_enabled: boolean;
    messages_enabled: boolean;
    properties_services_enabled: boolean;
    saved_searches_enabled: boolean;
    in_app_enabled: boolean;
  } | null
): boolean {
  // Security, verification, and critical system notices always deliver
  if (category === 'security' || category === 'verification' || category === 'system') return true;
  if (!prefs) return true;
  if (!prefs.in_app_enabled) return false;
  if (category === 'order') return prefs.orders_enabled;
  if (category === 'bid' || category === 'offer') return prefs.bids_offers_enabled;
  if (category === 'message') return prefs.messages_enabled;
  if (category === 'property' || category === 'service') return prefs.properties_services_enabled;
  if (category === 'saved_search') return prefs.saved_searches_enabled;
  return true;
}

export async function createNotification(
  params: {
    userId: string;
    category: NotificationCategory;
    title: string;
    body: string;
    linkHref?: string;
    priority?: NotificationPriority;
    metadata?: Record<string, unknown>;
  },
  client?: PoolClient
): Promise<NotificationPayload | null> {
  const exec = client
    ? <T extends Record<string, unknown>>(sql: string, vals: unknown[]) => client.query<T>(sql, vals)
    : <T extends Record<string, unknown>>(sql: string, vals: unknown[]) => query<T>(sql, vals);

  // Respect user notification preferences for non-security categories
  if (params.category !== 'security' && params.category !== 'verification' && params.category !== 'system') {
    const prefRes = await exec<{
      orders_enabled: boolean;
      bids_offers_enabled: boolean;
      messages_enabled: boolean;
      properties_services_enabled: boolean;
      saved_searches_enabled: boolean;
      in_app_enabled: boolean;
    }>(
      `SELECT orders_enabled, bids_offers_enabled, messages_enabled,
              properties_services_enabled, saved_searches_enabled, in_app_enabled
       FROM notification_preferences
       WHERE user_id = $1`,
      [params.userId]
    ).catch(() => ({ rows: [] }));

    if (!categoryAllowedByPrefs(params.category, prefRes.rows[0] ?? null)) {
      return null;
    }
  }

  const priority: NotificationPriority =
    params.priority ?? (params.category === 'security' || params.category === 'verification' ? 'high' : 'normal');

  const insRes = await exec<{
    id: string;
    created_at: Date;
  }>(
    `INSERT INTO notifications (user_id, category, priority, title, body, link_href, metadata_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     RETURNING id, created_at`,
    [
      params.userId,
      params.category,
      priority,
      params.title,
      params.body,
      params.linkHref ?? null,
      JSON.stringify(params.metadata ?? {}),
    ]
  );

  const row = insRes.rows[0];
  if (!row) return null;

  const payload: NotificationPayload = {
    id: row.id,
    userId: params.userId,
    category: params.category,
    priority,
    title: params.title,
    body: params.body,
    linkHref: params.linkHref ?? null,
    isRead: false,
    isArchived: false,
    createdAt: row.created_at.toISOString(),
  };

  // Emit asynchronously so DB commit completes before SSE subscribers refetch if needed
  setImmediate(() => {
    notificationBus.emit(`user:${params.userId}`, payload);
  });

  return payload;
}
