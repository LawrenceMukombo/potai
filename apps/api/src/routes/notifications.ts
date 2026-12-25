import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '@zambid/policy';
import { query } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  createNotification,
  notificationBus,
  type NotificationCategory,
  type NotificationPayload,
  type NotificationPriority,
} from '../services/notificationsService.js';

export const notificationsRouter = Router();

const VALID_CATEGORIES = new Set<string>([
  'order',
  'bid',
  'offer',
  'verification',
  'security',
  'message',
  'property',
  'service',
  'saved_search',
  'system',
]);

const preferencesPatchSchema = z.object({
  ordersEnabled: z.boolean().optional(),
  bidsOffersEnabled: z.boolean().optional(),
  messagesEnabled: z.boolean().optional(),
  propertiesServicesEnabled: z.boolean().optional(),
  savedSearchesEnabled: z.boolean().optional(),
  securityEnabled: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
});

const adminBroadcastSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5).max(1000),
  category: z.enum(['system', 'security', 'order', 'property', 'service']).default('system'),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  linkHref: z.string().trim().max(240).optional(),
  targetDistrictCode: z.string().trim().max(32).optional(),
});

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

/**
 * GET /api/v1/notifications
 * Filtered, searchable notification inbox with category counts and unread summary.
 */
notificationsRouter.get('/', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'active';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(100, Math.max(10, Number(req.query.limit ?? 40)));

    const conditions: string[] = ['user_id = $1'];
    const values: unknown[] = [userId];

    if (status === 'archived') {
      conditions.push('is_archived = TRUE');
    } else if (status === 'unread') {
      conditions.push('is_archived = FALSE AND is_read = FALSE');
    } else if (status === 'read') {
      conditions.push('is_archived = FALSE AND is_read = TRUE');
    } else {
      conditions.push('is_archived = FALSE');
    }

    if (category !== 'all' && VALID_CATEGORIES.has(category)) {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }

    if (q) {
      values.push(`%${q}%`);
      const idx = values.length;
      conditions.push(`(title ILIKE $${idx} OR body ILIKE $${idx})`);
    }

    values.push(limit);

    const [rows, countsRes] = await Promise.all([
      query<{
        id: string;
        category: string;
        priority: string;
        title: string;
        body: string;
        link_href: string | null;
        is_read: boolean;
        is_archived: boolean;
        read_at: Date | null;
        created_at: Date;
      }>(
        `SELECT id, category, priority, title, body, link_href, is_read, is_archived, read_at, created_at
         FROM notifications
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${values.length}`,
        values
      ),
      query<{
        unread_count: string;
        active_count: string;
        archived_count: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE is_archived = FALSE AND is_read = FALSE)::text AS unread_count,
           COUNT(*) FILTER (WHERE is_archived = FALSE)::text AS active_count,
           COUNT(*) FILTER (WHERE is_archived = TRUE)::text AS archived_count
         FROM notifications
         WHERE user_id = $1`,
        [userId]
      ),
    ]);

    const catBreakdownRes = await query<{ category: string; cnt: string }>(
      `SELECT category, COUNT(*)::text AS cnt
       FROM notifications
       WHERE user_id = $1 AND is_archived = FALSE
       GROUP BY category`,
      [userId]
    );
    const categoryCounts: Record<string, number> = {};
    for (const r of catBreakdownRes.rows) {
      categoryCounts[r.category] = Number(r.cnt);
    }

    const summary = countsRes.rows[0];

    res.json({
      success: true,
      message: 'Notifications retrieved.',
      correlationId: req.correlationId,
      data: {
        unreadCount: Number(summary?.unread_count ?? 0),
        activeCount: Number(summary?.active_count ?? 0),
        archivedCount: Number(summary?.archived_count ?? 0),
        categoryCounts,
        notifications: rows.rows.map((r) => ({
          id: r.id,
          category: r.category,
          priority: r.priority ?? 'normal',
          title: r.title,
          body: r.body,
          linkHref: r.link_href,
          isRead: r.is_read,
          isArchived: r.is_archived,
          readAt: r.read_at,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/notifications/stream
 * Real-time Server-Sent Events (SSE) stream for live notifications.
 */
notificationsRouter.get('/stream', authenticateRequired, (req, res) => {
  const userId = req.authUser!.id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: new Date().toISOString() })}\n\n`);

  const onNotification = (payload: NotificationPayload) => {
    res.write(`event: notification\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const eventKey = `user:${userId}`;
  notificationBus.on(eventKey, onNotification);

  const heartbeat = setInterval(() => {
    res.write(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    notificationBus.off(eventKey, onNotification);
    res.end();
  });
});

/**
 * GET /api/v1/notifications/preferences
 * Returns the user's notification category & channel preferences (defaults if not yet saved).
 */
notificationsRouter.get('/preferences', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const prefRes = await query<{
      orders_enabled: boolean;
      bids_offers_enabled: boolean;
      messages_enabled: boolean;
      properties_services_enabled: boolean;
      saved_searches_enabled: boolean;
      security_enabled: boolean;
      in_app_enabled: boolean;
      sms_enabled: boolean;
      email_enabled: boolean;
      sound_enabled: boolean;
      quiet_hours_start: string | null;
      quiet_hours_end: string | null;
      updated_at: Date;
    }>(
      `SELECT orders_enabled, bids_offers_enabled, messages_enabled,
              properties_services_enabled, saved_searches_enabled, security_enabled,
              in_app_enabled, sms_enabled, email_enabled, sound_enabled,
              quiet_hours_start, quiet_hours_end, updated_at
       FROM notification_preferences
       WHERE user_id = $1`,
      [userId]
    );

    const row = prefRes.rows[0];
    res.json({
      success: true,
      message: 'Notification preferences retrieved.',
      correlationId: req.correlationId,
      data: {
        ordersEnabled: row?.orders_enabled ?? true,
        bidsOffersEnabled: row?.bids_offers_enabled ?? true,
        messagesEnabled: row?.messages_enabled ?? true,
        propertiesServicesEnabled: row?.properties_services_enabled ?? true,
        savedSearchesEnabled: row?.saved_searches_enabled ?? true,
        securityEnabled: row?.security_enabled ?? true,
        inAppEnabled: row?.in_app_enabled ?? true,
        smsEnabled: row?.sms_enabled ?? true,
        emailEnabled: row?.email_enabled ?? true,
        soundEnabled: row?.sound_enabled ?? true,
        quietHoursStart: row?.quiet_hours_start ?? null,
        quietHoursEnd: row?.quiet_hours_end ?? null,
        updatedAt: row?.updated_at ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/notifications/preferences
 * Idempotent upsert of user notification preferences.
 */
notificationsRouter.patch('/preferences', authenticateRequired, async (req, res, next) => {
  try {
    const input = preferencesPatchSchema.parse(req.body);
    const userId = req.authUser!.id;

    const currentRes = await query<{
      orders_enabled: boolean;
      bids_offers_enabled: boolean;
      messages_enabled: boolean;
      properties_services_enabled: boolean;
      saved_searches_enabled: boolean;
      security_enabled: boolean;
      in_app_enabled: boolean;
      sms_enabled: boolean;
      email_enabled: boolean;
      sound_enabled: boolean;
      quiet_hours_start: string | null;
      quiet_hours_end: string | null;
    }>(`SELECT * FROM notification_preferences WHERE user_id = $1`, [userId]);
    const cur = currentRes.rows[0];

    const merged = {
      ordersEnabled: input.ordersEnabled ?? cur?.orders_enabled ?? true,
      bidsOffersEnabled: input.bidsOffersEnabled ?? cur?.bids_offers_enabled ?? true,
      messagesEnabled: input.messagesEnabled ?? cur?.messages_enabled ?? true,
      propertiesServicesEnabled: input.propertiesServicesEnabled ?? cur?.properties_services_enabled ?? true,
      savedSearchesEnabled: input.savedSearchesEnabled ?? cur?.saved_searches_enabled ?? true,
      securityEnabled: true, // Always keep security & verification alerts enabled
      inAppEnabled: input.inAppEnabled ?? cur?.in_app_enabled ?? true,
      smsEnabled: input.smsEnabled ?? cur?.sms_enabled ?? true,
      emailEnabled: input.emailEnabled ?? cur?.email_enabled ?? true,
      soundEnabled: input.soundEnabled ?? cur?.sound_enabled ?? true,
      quietHoursStart:
        input.quietHoursStart !== undefined ? input.quietHoursStart : (cur?.quiet_hours_start ?? null),
      quietHoursEnd:
        input.quietHoursEnd !== undefined ? input.quietHoursEnd : (cur?.quiet_hours_end ?? null),
    };

    await query(
      `INSERT INTO notification_preferences (
         user_id, orders_enabled, bids_offers_enabled, messages_enabled,
         properties_services_enabled, saved_searches_enabled, security_enabled,
         in_app_enabled, sms_enabled, email_enabled, sound_enabled,
         quiet_hours_start, quiet_hours_end, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         orders_enabled = EXCLUDED.orders_enabled,
         bids_offers_enabled = EXCLUDED.bids_offers_enabled,
         messages_enabled = EXCLUDED.messages_enabled,
         properties_services_enabled = EXCLUDED.properties_services_enabled,
         saved_searches_enabled = EXCLUDED.saved_searches_enabled,
         security_enabled = EXCLUDED.security_enabled,
         in_app_enabled = EXCLUDED.in_app_enabled,
         sms_enabled = EXCLUDED.sms_enabled,
         email_enabled = EXCLUDED.email_enabled,
         sound_enabled = EXCLUDED.sound_enabled,
         quiet_hours_start = EXCLUDED.quiet_hours_start,
         quiet_hours_end = EXCLUDED.quiet_hours_end,
         updated_at = NOW()`,
      [
        userId,
        merged.ordersEnabled,
        merged.bidsOffersEnabled,
        merged.messagesEnabled,
        merged.propertiesServicesEnabled,
        merged.savedSearchesEnabled,
        merged.securityEnabled,
        merged.inAppEnabled,
        merged.smsEnabled,
        merged.emailEnabled,
        merged.soundEnabled,
        merged.quietHoursStart,
        merged.quietHoursEnd,
      ]
    );

    res.json({
      success: true,
      message: 'Notification preferences saved.',
      correlationId: req.correlationId,
      data: merged,
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', authenticateRequired, async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    if (category && VALID_CATEGORIES.has(category)) {
      await query(
        `UPDATE notifications SET is_read = TRUE, read_at = NOW()
         WHERE user_id = $1 AND is_read = FALSE AND is_archived = FALSE AND category = $2`,
        [req.authUser!.id, category]
      );
    } else {
      await query(
        `UPDATE notifications SET is_read = TRUE, read_at = NOW()
         WHERE user_id = $1 AND is_read = FALSE AND is_archived = FALSE`,
        [req.authUser!.id]
      );
    }
    res.json({
      success: true,
      message: 'Notifications marked as read.',
      correlationId: req.correlationId,
      data: { readAll: true },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/archive-read', authenticateRequired, async (req, res, next) => {
  try {
    const result = await query(
      `UPDATE notifications SET is_archived = TRUE, archived_at = NOW()
       WHERE user_id = $1 AND is_read = TRUE AND is_archived = FALSE`,
      [req.authUser!.id]
    );
    res.json({
      success: true,
      message: `Archived ${result.rowCount ?? 0} read notifications.`,
      correlationId: req.correlationId,
      data: { archivedCount: result.rowCount ?? 0 },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', authenticateRequired, async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!isUuid(id)) throw new AppError(400, 'INVALID_ID', 'Invalid notification ID.');
    await query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW()
       WHERE id = $1::uuid AND user_id = $2`,
      [id, req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'Notification marked as read.',
      correlationId: req.correlationId,
      data: { id, isRead: true },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/unread', authenticateRequired, async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!isUuid(id)) throw new AppError(400, 'INVALID_ID', 'Invalid notification ID.');
    await query(
      `UPDATE notifications SET is_read = FALSE, read_at = NULL
       WHERE id = $1::uuid AND user_id = $2`,
      [id, req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'Notification marked as unread.',
      correlationId: req.correlationId,
      data: { id, isRead: false },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/archive', authenticateRequired, async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!isUuid(id)) throw new AppError(400, 'INVALID_ID', 'Invalid notification ID.');
    await query(
      `UPDATE notifications SET is_archived = TRUE, archived_at = NOW(), is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE id = $1::uuid AND user_id = $2`,
      [id, req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'Notification archived.',
      correlationId: req.correlationId,
      data: { id, isArchived: true },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/restore', authenticateRequired, async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!isUuid(id)) throw new AppError(400, 'INVALID_ID', 'Invalid notification ID.');
    await query(
      `UPDATE notifications SET is_archived = FALSE, archived_at = NULL
       WHERE id = $1::uuid AND user_id = $2`,
      [id, req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'Notification restored.',
      correlationId: req.correlationId,
      data: { id, isArchived: false },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/notifications/admin/broadcast
 * Admin-only instant announcement broadcast to all active users (or a specific district).
 */
notificationsRouter.post('/admin/broadcast', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin =
      hasPermission(actor.roles as never, 'config:manage') ||
      actor.roles.includes('superadmin') ||
      actor.roles.includes('config_admin');
    if (!isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'Only platform administrators can send broadcast announcements.');
    }

    const input = adminBroadcastSchema.parse(req.body);
    const recipientsRes = input.targetDistrictCode
      ? await query<{ id: string }>(
          `SELECT u.id
           FROM users u
           INNER JOIN user_profiles up ON up.user_id = u.id
           INNER JOIN districts d ON d.id = up.district_id
           WHERE u.account_status NOT IN ('suspended', 'closed') AND d.code = $1`,
          [input.targetDistrictCode.toUpperCase()]
        )
      : await query<{ id: string }>(
          `SELECT id FROM users WHERE account_status NOT IN ('suspended', 'closed')`,
          []
        );

    let sentCount = 0;
    for (const u of recipientsRes.rows) {
      const created = await createNotification({
        userId: u.id,
        category: input.category as NotificationCategory,
        priority: input.priority as NotificationPriority,
        title: input.title,
        body: input.body,
        linkHref: input.linkHref || '/notifications',
        metadata: { broadcastBy: actor.id, targetDistrictCode: input.targetDistrictCode ?? 'ALL' },
      });
      if (created) sentCount += 1;
    }

    await query(
      `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
       VALUES ($1, $2, 'notifications.broadcast', 'notification', 'broadcast', $3, $4::jsonb)`,
      [
        actor.id,
        actor.roles[0] ?? 'superadmin',
        req.correlationId,
        JSON.stringify({
          title: input.title,
          category: input.category,
          priority: input.priority,
          targetDistrictCode: input.targetDistrictCode ?? 'ALL',
          sentCount,
        }),
      ]
    );

    res.status(201).json({
      success: true,
      message: `Broadcast delivered to ${sentCount} user(s).`,
      correlationId: req.correlationId,
      data: { sentCount, targetDistrictCode: input.targetDistrictCode ?? 'ALL' },
    });
  } catch (err) {
    next(err);
  }
});
