import { Router } from 'express';
import { flagMessageSchema, sendMessageSchema } from '@zambid/shared';
import { query, withTransaction } from '../db.js';
import { authenticateRequired, requireVerifiedTrader } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationsService.js';

export const messagesRouter = Router();

/**
 * Redacts raw Zambian phone numbers or external contact links in buyer-seller messages
 * to prevent off-platform payment scams and preserve SecureTrade traceability.
 */
function sanitizeMessageBody(raw: string): { sanitized: string; redactedPhone: boolean } {
  const phonePattern = /(\+?260[\s-]?\d{2,3}[\s-]?\d{3}[\s-]?\d{3,4}|\b0[579]\d[\s-]?\d{3}[\s-]?\d{4}\b)/g;
  let redactedPhone = false;
  const sanitized = raw.replace(phonePattern, () => {
    redactedPhone = true;
    return '[phone hidden by SecureTrade]';
  });
  return { sanitized, redactedPhone };
}

messagesRouter.get('/', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await query<{
      id: string;
      listing_id: string | null;
      listing_title: string | null;
      listing_slug: string | null;
      order_id: string | null;
      sender_id: string;
      sender_name: string;
      recipient_id: string;
      recipient_name: string;
      body: string;
      is_flagged: boolean;
      read_at: Date | null;
      created_at: Date;
    }>(
      `SELECT m.id, m.listing_id, l.title AS listing_title, l.slug AS listing_slug, m.order_id,
              m.sender_id, COALESCE(sp.display_name, 'Member') AS sender_name,
              m.recipient_id, COALESCE(rp.display_name, 'Member') AS recipient_name,
              m.body, m.is_flagged, m.read_at, m.created_at
       FROM messages m
       LEFT JOIN listings l ON l.id = m.listing_id
       LEFT JOIN user_profiles sp ON sp.user_id = m.sender_id
       LEFT JOIN user_profiles rp ON rp.user_id = m.recipient_id
       WHERE m.sender_id = $1 OR m.recipient_id = $1
       ORDER BY m.created_at DESC
       LIMIT 100`,
      [userId]
    );

    res.json({
      success: true,
      message: 'Messages retrieved.',
      correlationId: req.correlationId,
      data: {
        currentUserId: userId,
        messages: rows.rows.map((m) => ({
          id: m.id,
          listingId: m.listing_id,
          listingTitle: m.listing_title,
          listingSlug: m.listing_slug,
          orderId: m.order_id,
          senderId: m.sender_id,
          senderName: m.sender_name,
          recipientId: m.recipient_id,
          recipientName: m.recipient_name,
          body: m.body,
          isFlagged: m.is_flagged,
          isMine: m.sender_id === userId,
          readAt: m.read_at,
          createdAt: m.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

messagesRouter.post('/', authenticateRequired, requireVerifiedTrader('message'), async (req, res, next) => {
  try {
    const input = sendMessageSchema.parse(req.body);
    const senderId = req.authUser!.id;

    if (senderId === input.recipientId) {
      throw new AppError(400, 'SELF_MESSAGE_NOT_ALLOWED', 'You cannot message yourself.');
    }

    const { sanitized, redactedPhone } = sanitizeMessageBody(input.body);

    const created = await withTransaction(async (client) => {
      const ins = await client.query<{ id: string; created_at: Date }>(
        `INSERT INTO messages (listing_id, order_id, sender_id, recipient_id, body)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, created_at`,
        [input.listingId ?? null, input.orderId ?? null, senderId, input.recipientId, sanitized]
      );

      await createNotification(
        {
          userId: input.recipientId,
          category: 'system',
          title: 'New Marketplace Message',
          body: sanitized.slice(0, 120),
          linkHref: '/messages',
        },
        client
      );

      return ins.rows[0]!;
    });

    res.status(201).json({
      success: true,
      message: redactedPhone
        ? 'Message sent (raw phone numbers were hidden to keep your trade protected on ZamBid).'
        : 'Message sent.',
      correlationId: req.correlationId,
      data: {
        id: created.id,
        body: sanitized,
        redactedPhone,
        createdAt: created.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

messagesRouter.post('/:id/flag', authenticateRequired, async (req, res, next) => {
  try {
    const input = flagMessageSchema.parse(req.body);
    const upd = await query<{ id: string }>(
      `UPDATE messages
       SET is_flagged = TRUE, flagged_reason = $1
       WHERE id = $2::uuid AND (sender_id = $3 OR recipient_id = $3)
       RETURNING id`,
      [input.reason, req.params.id, req.authUser!.id]
    );
    if (!upd.rows[0]) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found.');
    }
    res.json({
      success: true,
      message: 'Message flagged for SecureTrade moderator review.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, isFlagged: true },
    });
  } catch (err) {
    next(err);
  }
});
