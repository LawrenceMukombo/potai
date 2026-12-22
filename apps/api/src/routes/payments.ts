import crypto from 'node:crypto';
import { Router } from 'express';
import { hasPermission } from '@zambid/policy';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationsService.js';
import { verifyWebhookSignature } from '../services/paymentGatewayService.js';

export const paymentsRouter = Router();

/**
 * GET /api/v1/payments/config
 * Public payment rail & Bank of Zambia (BoZ) live protected escrow status.
 */
paymentsRouter.get('/config', async (_req, res) => {
  const live = config.protectedPaymentLive;
  res.json({
    success: true,
    message: live
      ? 'Bank of Zambia (BoZ) live protected payments are active.'
      : 'Payment configuration retrieved.',
    data: {
      protectedPaymentLive: live,
      bozAuthorised: live,
      bozApprovalReference: live ? config.bozApprovalReference : null,
      currency: 'ZMW',
      rails: live
        ? [
            { id: 'mtn_momo', label: 'MTN Mobile Money', sub: '096 / 076 Instant MoMo Prompt', requiresPhone: true },
            { id: 'airtel_money', label: 'Airtel Money', sub: '097 / 077 / 057 Instant Prompt', requiresPhone: true },
            { id: 'zamtel_kwacha', label: 'Zamtel Kwacha', sub: '095 / 075 Mobile Money', requiresPhone: true },
            { id: 'visa_mastercard', label: 'Visa / Mastercard', sub: '3D-Secure Bank Card', requiresPhone: false },
            { id: 'bank_transfer_ddacc', label: 'Zambian Bank EFT / DDACC', sub: 'Direct ZMW Bank Clearing', requiresPhone: false },
            { id: 'pay_at_collection', label: 'Pay at Collection Desk', sub: 'Direct settlement after inspection', requiresPhone: false },
          ]
        : [
            { id: 'sandbox_mtn_momo', label: 'MTN MoMo (Test)', sub: '096 / 076 Mobile Money', requiresPhone: true },
            { id: 'sandbox_airtel_money', label: 'Airtel Money (Test)', sub: '097 / 077 / 057 Mobile Money', requiresPhone: true },
            { id: 'sandbox_zamtel_kwacha', label: 'Zamtel Kwacha (Test)', sub: '095 / 075 Mobile Money', requiresPhone: true },
            { id: 'sandbox_card', label: 'Visa / Mastercard (Test)', sub: 'Simulated card auth', requiresPhone: false },
            { id: 'pay_at_collection', label: 'Pay at Collection Desk', sub: 'Direct settlement after inspection', requiresPhone: false },
          ],
    },
  });
});

/**
 * GET /api/v1/payments/my-transactions
 * Authenticated buyer/seller escrow & payout transaction ledger.
 */
paymentsRouter.get('/my-transactions', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await query<{
      id: string;
      order_id: string;
      order_number: string;
      payment_rail: string;
      provider_reference: string;
      amount_ngwee: string;
      platform_fee_ngwee: string;
      seller_net_ngwee: string;
      status: string;
      is_live_boz: boolean;
      escrow_held_at: Date | null;
      escrow_released_at: Date | null;
      refunded_at: Date | null;
      created_at: Date;
      buyer_id: string;
      seller_id: string;
    }>(
      `SELECT pt.id, pt.order_id, o.order_number, pt.payment_rail, pt.provider_reference,
              pt.amount_ngwee::text, pt.platform_fee_ngwee::text, pt.seller_net_ngwee::text,
              pt.status, pt.is_live_boz, pt.escrow_held_at, pt.escrow_released_at,
              pt.refunded_at, pt.created_at, pt.buyer_id, pt.seller_id
       FROM payment_transactions pt
       INNER JOIN orders o ON o.id = pt.order_id
       WHERE pt.buyer_id = $1 OR pt.seller_id = $1
       ORDER BY pt.created_at DESC
       LIMIT 100`,
      [userId]
    );

    res.json({
      success: true,
      message: 'Payment transactions retrieved.',
      data: {
        transactions: rows.rows.map((r) => ({
          id: r.id,
          orderId: r.order_id,
          orderNumber: r.order_number,
          role: r.buyer_id === userId ? 'buyer' : 'seller',
          paymentRail: r.payment_rail,
          providerReference: r.provider_reference,
          amountNgwee: Number(r.amount_ngwee),
          platformFeeNgwee: Number(r.platform_fee_ngwee),
          sellerNetNgwee: Number(r.seller_net_ngwee),
          status: r.status,
          isLiveBoz: r.is_live_boz,
          escrowHeldAt: r.escrow_held_at,
          escrowReleasedAt: r.escrow_released_at,
          refundedAt: r.refunded_at,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/payments/:orderId/confirm-delivery-release
 * Buyer (or Finance/Ops admin) confirms delivery/inspection and releases BoZ-protected escrow to seller.
 */
paymentsRouter.post('/:orderId/confirm-delivery-release', authenticateRequired, async (req, res, next) => {
  try {
    const orderId = String(req.params.orderId ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      throw new AppError(400, 'INVALID_ORDER_ID', 'Invalid order ID.');
    }

    const actor = req.authUser!;
    const isOpsFinance =
      hasPermission(actor.roles as never, 'config:manage') ||
      actor.roles.includes('superadmin') ||
      actor.roles.includes('finance_approver');

    const result = await withTransaction(async (client) => {
      const ordRes = await client.query<{
        id: string;
        order_number: string;
        buyer_id: string;
        seller_id: string;
        status: string;
        payment_status: string;
        seller_proceeds_ngwee: string;
      }>(
        `SELECT id, order_number, buyer_id, seller_id, status, payment_status, seller_proceeds_ngwee::text
         FROM orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );
      const ord = ordRes.rows[0];
      if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (ord.buyer_id !== actor.id && !isOpsFinance) {
        throw new AppError(403, 'FORBIDDEN', 'Only the buyer or authorised operations officer can release escrow.');
      }
      if (ord.payment_status === 'released') {
        throw new AppError(409, 'ALREADY_RELEASED', 'Escrow funds have already been released to the seller.');
      }
      if (ord.payment_status !== 'protected_held') {
        throw new AppError(400, 'NOT_IN_ESCROW', 'This order does not have funds held in protected escrow.');
      }

      const sellerNet = Number(ord.seller_proceeds_ngwee);

      await client.query(
        `UPDATE orders
         SET status = 'completed',
             payment_status = 'released',
             delivered_at = COALESCE(delivered_at, NOW()),
             tracking_note = 'Delivery confirmed. Protected escrow funds released to seller.',
             updated_at = NOW()
         WHERE id = $1`,
        [orderId]
      );

      const txUpd = await client.query<{ id: string; provider_reference: string; payment_rail: string; is_live_boz: boolean }>(
        `UPDATE payment_transactions
         SET status = 'released_to_seller', escrow_released_at = NOW(), updated_at = NOW()
         WHERE order_id = $1 AND status IN ('authorized_escrow', 'pending_prompt')
         RETURNING id, provider_reference, payment_rail, is_live_boz`,
        [orderId]
      );
      const tx = txUpd.rows[0];

      // Balanced double-entry payout release journal
      const journalId = crypto.randomUUID();
      const rail = tx?.payment_rail ?? 'mtn_momo';
      const isSandbox = tx ? !tx.is_live_boz : !config.protectedPaymentLive;
      await client.query(
        `INSERT INTO ledger_entries (journal_id, order_id, account_code, direction, amount_ngwee, payment_rail, is_sandbox)
         VALUES ($1, $2, 'seller_payable', 'debit', $3, $4, $5),
                ($1, $2, 'seller_payout_disbursed', 'credit', $3, $4, $5)`,
        [journalId, orderId, sellerNet, rail, isSandbox]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'payment.escrow_released', 'order', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          actor.roles[0] ?? 'verified_buyer',
          orderId,
          req.correlationId,
          JSON.stringify({
            orderNumber: ord.order_number,
            sellerNetNgwee: sellerNet,
            providerReference: tx?.provider_reference ?? null,
            isLiveBoz: tx?.is_live_boz ?? config.protectedPaymentLive,
          }),
        ]
      );

      return {
        orderNumber: ord.order_number,
        sellerId: ord.seller_id,
        sellerNetNgwee: sellerNet,
        providerReference: tx?.provider_reference ?? null,
      };
    });

    await createNotification({
      userId: result.sellerId,
      category: 'order',
      title: `Escrow Payout Released — ${result.orderNumber}`,
      body: `Buyer confirmed receipt. Net proceeds K${(result.sellerNetNgwee / 100).toLocaleString('en-ZM')} released to your payout account.`,
      linkHref: '/seller/listings',
    });

    res.json({
      success: true,
      message: `Delivery confirmed and escrow released for order ${result.orderNumber}.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/payments/:orderId/refund
 * Finance/Ops administrator refunds BoZ-protected escrow back to buyer on approved dispute/return.
 */
paymentsRouter.post('/:orderId/refund', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isOpsFinance =
      hasPermission(actor.roles as never, 'config:manage') ||
      actor.roles.includes('superadmin') ||
      actor.roles.includes('finance_approver');
    if (!isOpsFinance) {
      throw new AppError(403, 'FORBIDDEN', 'Authorised finance or operations role required to issue escrow refunds.');
    }

    const orderId = String(req.params.orderId ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      throw new AppError(400, 'INVALID_ORDER_ID', 'Invalid order ID.');
    }

    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 5
      ? req.body.reason.trim()
      : 'Approved buyer protection escrow refund.';

    const refunded = await withTransaction(async (client) => {
      const ordRes = await client.query<{
        id: string;
        order_number: string;
        buyer_id: string;
        payment_status: string;
        total_ngwee: string;
      }>(
        `SELECT id, order_number, buyer_id, payment_status, total_ngwee::text
         FROM orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );
      const ord = ordRes.rows[0];
      if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (ord.payment_status !== 'protected_held') {
        throw new AppError(400, 'NOT_REFUNDABLE', 'Only orders currently held in protected escrow can be refunded.');
      }

      const total = Number(ord.total_ngwee);

      await client.query(
        `UPDATE orders
         SET status = 'cancelled',
             payment_status = 'refunded',
             tracking_note = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [orderId, `Escrow refunded: ${reason}`]
      );

      await client.query(
        `UPDATE payment_transactions
         SET status = 'refunded', refunded_at = NOW(), updated_at = NOW()
         WHERE order_id = $1 AND status IN ('authorized_escrow', 'pending_prompt')`,
        [orderId]
      );

      const journalId = crypto.randomUUID();
      await client.query(
        `INSERT INTO ledger_entries (journal_id, order_id, account_code, direction, amount_ngwee, payment_rail, is_sandbox)
         VALUES ($1, $2, 'boz_escrow_trust_asset', 'credit', $3, 'refund', $4),
                ($1, $2, 'buyer_refund_disbursed', 'debit', $3, 'refund', $4)`,
        [journalId, orderId, total, !config.protectedPaymentLive]
      );

      return { orderNumber: ord.order_number, buyerId: ord.buyer_id, amountNgwee: total };
    });

    await createNotification({
      userId: refunded.buyerId,
      category: 'order',
      title: `Escrow Refund Issued — ${refunded.orderNumber}`,
      body: `K${(refunded.amountNgwee / 100).toLocaleString('en-ZM')} has been refunded from protected escrow.`,
      linkHref: '/purchases',
    });

    res.json({
      success: true,
      message: `Escrow refund completed for order ${refunded.orderNumber}.`,
      data: refunded,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/payments/webhook
 * Signed HMAC-SHA256 webhook receiver for live Mobile Money / Card PSP callbacks.
 */
paymentsRouter.post('/webhook', async (req, res, next) => {
  try {
    const sig = req.header('x-potai-signature') ?? req.header('x-webhook-signature');
    const raw = JSON.stringify(req.body ?? {});
    if (!verifyWebhookSignature(raw, sig)) {
      throw new AppError(401, 'INVALID_SIGNATURE', 'Webhook signature verification failed.');
    }

    const reference = String(req.body?.reference ?? '').trim();
    const eventStatus = String(req.body?.status ?? '').toLowerCase();
    if (!reference) {
      throw new AppError(400, 'MISSING_REFERENCE', 'Missing provider reference.');
    }

    const nextStatus =
      eventStatus === 'successful' || eventStatus === 'completed'
        ? 'authorized_escrow'
        : eventStatus === 'failed'
          ? 'failed'
          : null;

    if (nextStatus) {
      await query(
        `UPDATE payment_transactions
         SET status = $2,
             webhook_payload_json = $3::jsonb,
             escrow_held_at = CASE WHEN $2 = 'authorized_escrow' THEN COALESCE(escrow_held_at, NOW()) ELSE escrow_held_at END,
             updated_at = NOW()
         WHERE provider_reference = $1`,
        [reference, nextStatus, raw]
      );
    }

    res.json({ success: true, message: 'Webhook processed.', data: { reference, status: nextStatus } });
  } catch (err) {
    next(err);
  }
});
