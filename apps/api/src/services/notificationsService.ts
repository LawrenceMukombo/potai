import type { PoolClient } from 'pg';
import { query } from '../db.js';

export type NotificationCategory = 'order' | 'bid' | 'offer' | 'verification' | 'security' | 'system';

export async function createNotification(
  params: {
    userId: string;
    category: NotificationCategory;
    title: string;
    body: string;
    linkHref?: string;
  },
  client?: PoolClient
): Promise<void> {
  const sql = `INSERT INTO notifications (user_id, category, title, body, link_href)
               VALUES ($1, $2, $3, $4, $5)`;
  const vals = [params.userId, params.category, params.title, params.body, params.linkHref ?? null];
  if (client) {
    await client.query(sql, vals);
  } else {
    await query(sql, vals);
  }
}
