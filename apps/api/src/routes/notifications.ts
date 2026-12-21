import { Router } from 'express';
import { query } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await query<{
      id: string;
      category: string;
      title: string;
      body: string;
      link_href: string | null;
      is_read: boolean;
      created_at: Date;
    }>(
      `SELECT id, category, title, body, link_href, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [userId]
    );

    const unreadCount = rows.rows.filter((r) => !r.is_read).length;

    res.json({
      success: true,
      message: 'Notifications retrieved.',
      correlationId: req.correlationId,
      data: {
        unreadCount,
        notifications: rows.rows.map((r) => ({
          id: r.id,
          category: r.category,
          title: r.title,
          body: r.body,
          linkHref: r.link_href,
          isRead: r.is_read,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', authenticateRequired, async (req, res, next) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW()
       WHERE id = $1::uuid AND user_id = $2`,
      [req.params.id, req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'Notification marked as read.',
      correlationId: req.correlationId,
      data: { id: req.params.id, isRead: true },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', authenticateRequired, async (req, res, next) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW()
       WHERE user_id = $1 AND is_read = FALSE`,
      [req.authUser!.id]
    );
    res.json({
      success: true,
      message: 'All notifications marked as read.',
      correlationId: req.correlationId,
      data: { readAll: true },
    });
  } catch (err) {
    next(err);
  }
});
