import crypto from 'node:crypto';
import { Router } from 'express';
import {
  approveSettlementProposalSchema,
  createOrderSchema,
  createSettlementProposalSchema,
  deskHandoverSchema,
  maskPhoneForDisplay,
  openDisputeSchema,
  orderFeedbackSchema,
  orderReturnRequestSchema,
  resolveDisputeSchema,
  sellerFulfilmentUpdateSchema,
} from '@zambid/shared';
import { calculateOrderFeeAllocation, canApproveSettlement, hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired, requireVerifiedTrader } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { config } from '../config.js';
import { createNotification } from '../services/notificationsService.js';
import {
  getRailDisplayLabel,
  isPrepaidRail,
  recordProtectedEscrowPayment,
} from '../services/paymentGatewayService.js';

export const ordersRouter = Router();

function generateOrderNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = String(crypto.randomInt(10000, 99999));
  return `ZB-${year}-${suffix}`;
}

function generateHandoverCode(): string {
  return `ZB-${crypto.randomInt(1000, 9999)}`;
}

function generateCheckoutGroupRef(): string {
  const year = new Date().getUTCFullYear();
  const suffix = String(crypto.randomInt(10000, 99999));
  return `CHK-${year}-${suffix}`;
}

/**
 * POST /api/v1/orders/cart-sellers
 * Resolves verified seller info for listing IDs in a buyer's cart so checkout can group
 * items by seller and allow the buyer to choose which seller(s) to pay now.
 */
ordersRouter.post('/cart-sellers', async (req, res, next) => {
  try {
    const rawIds = Array.isArray(req.body?.listingIds) ? req.body.listingIds : [];
    const listingIds = rawIds
      .filter((id: unknown): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id))
      .slice(0, 50);

    if (listingIds.length === 0) {
      res.json({ success: true, message: 'No listings provided.', data: { sellersByListingId: {} } });
      return;
    }

    const rows = await query<{
      listing_id: string;
      seller_id: string;
      seller_name: string;
      seller_verified: boolean;
    }>(
      `SELECT l.id AS listing_id,
              l.seller_id,
              COALESCE(sp.display_name, 'Verified Seller') AS seller_name,
              (su.verification_status = 'verified_active') AS seller_verified
       FROM listings l
       INNER JOIN users su ON su.id = l.seller_id
       LEFT JOIN user_profiles sp ON sp.user_id = su.id
       WHERE l.id = ANY($1::uuid[])`,
      [listingIds]
    );

    const sellersByListingId: Record<string, { sellerId: string; sellerName: string; sellerVerified: boolean }> = {};
    for (const r of rows.rows) {
      sellersByListingId[r.listing_id] = {
        sellerId: r.seller_id,
        sellerName: r.seller_name,
        sellerVerified: r.seller_verified,
      };
    }

    res.json({
      success: true,
      message: 'Cart seller metadata resolved.',
      data: { sellersByListingId },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/orders/purchases
 * eBay-style Purchase History: returns all current and past purchases for the signed-in user,
 * with search (order number / item title / seller), status filter, and time-period filter.
 */
ordersRouter.get('/purchases', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const period = typeof req.query.period === 'string' ? req.query.period : 'all';

    const conditions: string[] = ['o.buyer_id = $1'];
    const values: unknown[] = [userId];

    if (statusFilter === 'active') {
      conditions.push(`o.status IN ('placed', 'awaiting_handover', 'in_transit', 'ready_for_pickup')`);
    } else if (statusFilter === 'completed') {
      conditions.push(`o.status IN ('delivered', 'completed')`);
    } else if (statusFilter === 'returns') {
      conditions.push(`o.status IN ('return_requested', 'cancelled')`);
    }

    if (period === 'last_30_days') {
      conditions.push(`o.placed_at >= NOW() - INTERVAL '30 days'`);
    } else if (period === 'last_6_months') {
      conditions.push(`o.placed_at >= NOW() - INTERVAL '180 days'`);
    } else if (period === '2026') {
      conditions.push(`EXTRACT(YEAR FROM o.placed_at) = 2026`);
    } else if (period === '2025') {
      conditions.push(`EXTRACT(YEAR FROM o.placed_at) = 2025`);
    }

    if (q) {
      values.push(`%${q}%`);
      const idx = values.length;
      conditions.push(`(
        o.order_number ILIKE $${idx}
        OR COALESCE(sp.display_name, '') ILIKE $${idx}
        OR EXISTS (
          SELECT 1 FROM order_items oi
          WHERE oi.order_id = o.id AND oi.title_snapshot ILIKE $${idx}
        )
      )`);
    }

    const ordersRes = await query<{
      id: string;
      order_number: string;
      status: string;
      payment_status: string;
      fulfilment_method: string;
      item_subtotal_ngwee: string;
      delivery_fee_ngwee: string;
      platform_commission_ngwee: string;
      total_ngwee: string;
      currency: string;
      handover_code: string | null;
      tracking_note: string | null;
      return_reason: string | null;
      buyer_review_rating: number | null;
      buyer_review_comment: string | null;
      reviewed_at: Date | null;
      placed_at: Date;
      delivered_at: Date | null;
      seller_display_name: string;
      seller_verified: boolean;
      district_name: string | null;
      pickup_point_name: string | null;
    }>(
      `SELECT o.id, o.order_number, o.status, o.payment_status, o.fulfilment_method,
              o.item_subtotal_ngwee::text, o.delivery_fee_ngwee::text,
              o.platform_commission_ngwee::text, o.total_ngwee::text, o.currency,
              o.handover_code, o.tracking_note, o.return_reason,
              o.buyer_review_rating, o.buyer_review_comment, o.reviewed_at,
              o.placed_at, o.delivered_at,
              COALESCE(sp.display_name, 'Verified Seller') AS seller_display_name,
              (su.verification_status = 'verified_active') AS seller_verified,
              d.name AS district_name,
              pp.name AS pickup_point_name
       FROM orders o
       INNER JOIN users su ON su.id = o.seller_id
       LEFT JOIN user_profiles sp ON sp.user_id = su.id
       LEFT JOIN districts d ON d.id = o.district_id
       LEFT JOIN pickup_points pp ON pp.id = o.pickup_point_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY o.placed_at DESC
       LIMIT 100`,
      values
    );

    const orderIds = ordersRes.rows.map((o) => o.id);
    const itemsByOrder = new Map<
      string,
      Array<{
        id: string;
        listingId: string | null;
        listingSlug: string;
        title: string;
        imageUrl: string | null;
        condition: string;
        unitPriceNgwee: number;
        quantity: number;
        lineTotalNgwee: number;
      }>
    >();

    if (orderIds.length > 0) {
      const itemsRes = await query<{
        id: string;
        order_id: string;
        listing_id: string | null;
        listing_slug: string;
        title_snapshot: string;
        image_url_snapshot: string | null;
        condition_snapshot: string;
        unit_price_ngwee: string;
        quantity: number;
        line_total_ngwee: string;
      }>(
        `SELECT id, order_id, listing_id, listing_slug, title_snapshot, image_url_snapshot,
                condition_snapshot, unit_price_ngwee::text, quantity, line_total_ngwee::text
         FROM order_items
         WHERE order_id = ANY($1::uuid[])
         ORDER BY created_at ASC`,
        [orderIds]
      );

      for (const row of itemsRes.rows) {
        const list = itemsByOrder.get(row.order_id) ?? [];
        list.push({
          id: row.id,
          listingId: row.listing_id,
          listingSlug: row.listing_slug,
          title: row.title_snapshot,
          imageUrl: row.image_url_snapshot,
          condition: row.condition_snapshot,
          unitPriceNgwee: Number(row.unit_price_ngwee),
          quantity: row.quantity,
          lineTotalNgwee: Number(row.line_total_ngwee),
        });
        itemsByOrder.set(row.order_id, list);
      }
    }

    // Aggregate summary across all buyer's orders (unfiltered)
    const summaryRes = await query<{
      total_orders: string;
      active_orders: string;
      completed_orders: string;
      total_spent_ngwee: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_orders,
         COUNT(*) FILTER (WHERE status IN ('placed','awaiting_handover','in_transit','ready_for_pickup'))::text AS active_orders,
         COUNT(*) FILTER (WHERE status IN ('delivered','completed'))::text AS completed_orders,
         COALESCE(SUM(total_ngwee) FILTER (WHERE status <> 'cancelled'), 0)::text AS total_spent_ngwee
       FROM orders
       WHERE buyer_id = $1`,
      [userId]
    );
    const sumRow = summaryRes.rows[0];

    res.json({
      success: true,
      message: 'Purchase history retrieved.',
      correlationId: req.correlationId,
      data: {
        summary: {
          totalOrders: Number(sumRow?.total_orders ?? 0),
          activeOrders: Number(sumRow?.active_orders ?? 0),
          completedOrders: Number(sumRow?.completed_orders ?? 0),
          totalSpentNgwee: Number(sumRow?.total_spent_ngwee ?? 0),
        },
        orders: ordersRes.rows.map((o) => ({
          id: o.id,
          orderNumber: o.order_number,
          status: o.status,
          paymentStatus: o.payment_status,
          fulfilmentMethod: o.fulfilment_method,
          itemSubtotalNgwee: Number(o.item_subtotal_ngwee),
          deliveryFeeNgwee: Number(o.delivery_fee_ngwee),
          platformCommissionNgwee: Number(o.platform_commission_ngwee),
          totalNgwee: Number(o.total_ngwee),
          currency: o.currency,
          handoverCode: o.handover_code,
          trackingNote: o.tracking_note,
          returnReason: o.return_reason,
          review: o.buyer_review_rating
            ? {
                rating: o.buyer_review_rating,
                comment: o.buyer_review_comment ?? '',
                reviewedAt: o.reviewed_at,
              }
            : null,
          placedAt: o.placed_at,
          deliveredAt: o.delivered_at,
          seller: {
            displayName: o.seller_display_name,
            verified: o.seller_verified,
          },
          location: {
            districtName: o.district_name,
            pickupPointName: o.pickup_point_name,
          },
          items: itemsByOrder.get(o.id) ?? [],
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/orders
 * Creates one or more split sub-orders from Cart or Buy-It-Now (verified buyers only).
 * Multi-seller carts are atomically grouped by seller under one shared checkout_group_id / checkout_group_ref
 * so the buyer makes ONE payment while each seller receives an independent order, handover code, and BoZ escrow allocation.
 */
ordersRouter.post('/', authenticateRequired, requireVerifiedTrader('buy'), async (req, res, next) => {
  try {
    const input = createOrderSchema.parse(req.body);
    const buyerId = req.authUser!.id;

    const created = await withTransaction(async (client) => {
      const listingIds = input.items.map((i) => i.listingId);
      const listingsRes = await client.query<{
        id: string;
        seller_id: string;
        seller_name: string;
        district_id: string;
        pickup_point_id: string | null;
        slug: string;
        title: string;
        condition: string;
        price_ngwee: string;
        quantity_available: number;
        status: string;
        primary_image_url: string | null;
      }>(
        `SELECT l.id, l.seller_id,
                COALESCE(sp.display_name, 'Verified Seller') AS seller_name,
                l.district_id, l.pickup_point_id, l.slug, l.title, l.condition,
                l.price_ngwee::text, l.quantity_available, l.status,
                (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS primary_image_url
         FROM listings l
         INNER JOIN users su ON su.id = l.seller_id
         LEFT JOIN user_profiles sp ON sp.user_id = su.id
         WHERE l.id = ANY($1::uuid[])
         FOR UPDATE OF l`,
        [listingIds]
      );

      const byId = new Map(listingsRes.rows.map((l) => [l.id, l]));

      interface SellerGroup {
        sellerId: string;
        sellerName: string;
        districtId: string;
        pickupPointId: string | null;
        itemSubtotalNgwee: number;
        lines: Array<{
          listingId: string;
          slug: string;
          title: string;
          imageUrl: string | null;
          condition: string;
          unitPriceNgwee: number;
          quantity: number;
          lineTotalNgwee: number;
        }>;
      }

      const sellerGroups = new Map<string, SellerGroup>();

      for (const reqItem of input.items) {
        const listing = byId.get(reqItem.listingId);
        if (!listing || listing.status !== 'active') {
          throw new AppError(400, 'LISTING_UNAVAILABLE', 'One or more selected items are no longer available.');
        }
        if (listing.quantity_available < reqItem.quantity) {
          throw new AppError(409, 'INSUFFICIENT_STOCK', `Insufficient stock available for "${listing.title}".`);
        }

        const unitPriceNgwee = Number(listing.price_ngwee);
        const lineTotalNgwee = unitPriceNgwee * reqItem.quantity;

        let group = sellerGroups.get(listing.seller_id);
        if (!group) {
          group = {
            sellerId: listing.seller_id,
            sellerName: listing.seller_name,
            districtId: listing.district_id,
            pickupPointId: listing.pickup_point_id,
            itemSubtotalNgwee: 0,
            lines: [],
          };
          sellerGroups.set(listing.seller_id, group);
        }

        group.itemSubtotalNgwee += lineTotalNgwee;
        group.lines.push({
          listingId: listing.id,
          slug: listing.slug,
          title: listing.title,
          imageUrl: listing.primary_image_url,
          condition: listing.condition,
          unitPriceNgwee,
          quantity: reqItem.quantity,
          lineTotalNgwee,
        });

        await client.query(
          `UPDATE listings
           SET quantity_available = quantity_available - $1,
               status = CASE WHEN quantity_available - $1 <= 0 THEN 'out_of_stock' ELSE status END,
               updated_at = NOW()
           WHERE id = $2`,
          [reqItem.quantity, listing.id]
        );
      }

      const districtDeliveryMap: Record<string, number> = {
        SOLWEZI: 5_000,
        MANYAMA: 6_500,
        KALUMBILA: 8_500,
      };
      const perSellerDeliveryNgwee =
        input.fulfilmentMethod === 'local_courier'
          ? (districtDeliveryMap[input.deliveryDistrictCode ?? 'SOLWEZI'] ?? 5_000)
          : 0;

      const checkoutGroupId = crypto.randomUUID();
      const checkoutGroupRef = generateCheckoutGroupRef();
      const isPrepaid = isPrepaidRail(input.paymentMethod);
      const paymentStatus = isPrepaid ? 'protected_held' : 'pending_direct_settlement';
      const railLabel = getRailDisplayLabel(input.paymentMethod);
      const maskedPayer = input.payerPhone ? maskPhoneForDisplay(input.payerPhone) : null;

      const createdOrders: Array<{
        id: string;
        orderNumber: string;
        sellerId: string;
        sellerName: string;
        itemCount: number;
        subtotalNgwee: number;
        deliveryFeeNgwee: number;
        platformCommissionNgwee: number;
        sellerProceedsNgwee: number;
        totalNgwee: number;
        handoverCode: string;
        paymentStatus: string;
        paymentReference: string | null;
      }> = [];

      let grandTotalNgwee = 0;

      for (const group of sellerGroups.values()) {
        const fees = calculateOrderFeeAllocation(group.itemSubtotalNgwee, perSellerDeliveryNgwee);
        const orderNumber = generateOrderNumber();
        const handoverCode = generateHandoverCode();
        const trackingNote = isPrepaid
          ? `${config.protectedPaymentLive ? 'BoZ Live Escrow Paid' : 'Sandbox Checkout Paid'} (${railLabel}${
              sellerGroups.size > 1 ? ` · Split Checkout ${checkoutGroupRef}` : ''
            }). ${
              input.fulfilmentMethod === 'pickup_inspection'
                ? 'Funds protected in escrow until supervised inspection handover.'
                : 'Funds protected in escrow until local courier delivery is confirmed.'
            }`
          : input.fulfilmentMethod === 'pickup_inspection'
            ? 'Order confirmed. Pay at Zachi Computer Centre during supervised inspection.'
            : 'Order confirmed. Pay on local courier delivery.';

        const orderRes = await client.query<{ id: string; order_number: string }>(
          `INSERT INTO orders (
             order_number, buyer_id, seller_id, district_id, pickup_point_id,
             fulfilment_method, status, payment_status,
             item_subtotal_ngwee, delivery_fee_ngwee, platform_commission_ngwee,
             seller_proceeds_ngwee, total_ngwee, handover_code, tracking_note, buyer_note,
             checkout_group_id, checkout_group_ref
           ) VALUES ($1,$2,$3,$4,$5,$6,'awaiting_handover',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           RETURNING id, order_number`,
          [
            orderNumber,
            buyerId,
            group.sellerId,
            group.districtId,
            group.pickupPointId,
            input.fulfilmentMethod,
            paymentStatus,
            fees.itemSubtotalNgwee,
            fees.deliveryFeeNgwee,
            fees.platformCommissionNgwee,
            fees.sellerProceedsNgwee,
            fees.buyerTotalNgwee,
            handoverCode,
            trackingNote,
            input.buyerNote ?? null,
            checkoutGroupId,
            checkoutGroupRef,
          ]
        );
        const order = orderRes.rows[0]!;

        let paymentReference: string | null = null;
        if (isPrepaid) {
          const payResult = await recordProtectedEscrowPayment(client, {
            orderId: order.id,
            orderNumber: order.order_number,
            buyerId,
            sellerId: group.sellerId,
            paymentRail: input.paymentMethod,
            payerPhone: input.payerPhone ?? null,
            payerPhoneMasked: maskedPayer,
            amountNgwee: fees.buyerTotalNgwee,
            platformFeeNgwee: fees.platformCommissionNgwee,
            sellerNetNgwee: fees.sellerProceedsNgwee,
            deliveryFeeNgwee: fees.deliveryFeeNgwee,
            checkoutGroupId,
            checkoutGroupRef,
          });
          paymentReference = payResult.providerReference;
        }

        for (const line of group.lines) {
          await client.query(
            `INSERT INTO order_items (
               order_id, listing_id, listing_slug, title_snapshot, image_url_snapshot,
               condition_snapshot, unit_price_ngwee, quantity, line_total_ngwee
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              order.id,
              line.listingId,
              line.slug,
              line.title,
              line.imageUrl,
              line.condition,
              line.unitPriceNgwee,
              line.quantity,
              line.lineTotalNgwee,
            ]
          );
        }

        await client.query(
          `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
           VALUES ($1, $2, 'order.placed', 'order', $3::text, $4, $5::jsonb)`,
          [
            buyerId,
            req.authUser!.roles[0] ?? 'verified_buyer',
            order.id,
            req.correlationId,
            JSON.stringify({
              orderNumber: order.order_number,
              sellerId: group.sellerId,
              checkoutGroupRef,
              sellerCount: sellerGroups.size,
              totalNgwee: fees.buyerTotalNgwee,
            }),
          ]
        );

        await client.query(
          `INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload_json, idempotency_key)
           VALUES ('order.placed', 'order', $1::text, $2::jsonb, $3)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [
            order.id,
            JSON.stringify({ orderId: order.id, orderNumber: order.order_number, buyerId, sellerId: group.sellerId, checkoutGroupRef }),
            `order.placed:${order.id}`,
          ]
        );

        if (group.sellerId && group.sellerId !== buyerId) {
          await createNotification(
            {
              userId: group.sellerId,
              category: 'order',
              title: `New Sale: ${order.order_number}`,
              body: `A verified buyer placed an order worth K${(fees.buyerTotalNgwee / 100).toLocaleString('en-ZM')} (your net payout K${(fees.sellerProceedsNgwee / 100).toLocaleString('en-ZM')}).`,
              linkHref: '/seller/listings',
            },
            client
          );
        }

        grandTotalNgwee += fees.buyerTotalNgwee;
        createdOrders.push({
          id: order.id,
          orderNumber: order.order_number,
          sellerId: group.sellerId,
          sellerName: group.sellerName,
          itemCount: group.lines.reduce((s, l) => s + l.quantity, 0),
          subtotalNgwee: fees.itemSubtotalNgwee,
          deliveryFeeNgwee: fees.deliveryFeeNgwee,
          platformCommissionNgwee: fees.platformCommissionNgwee,
          sellerProceedsNgwee: fees.sellerProceedsNgwee,
          totalNgwee: fees.buyerTotalNgwee,
          handoverCode,
          paymentStatus,
          paymentReference,
        });
      }

      const first = createdOrders[0]!;
      await createNotification(
        {
          userId: buyerId,
          category: 'order',
          title:
            createdOrders.length > 1
              ? `Split Checkout Confirmed (${createdOrders.length} Sellers · ${checkoutGroupRef})`
              : `Order ${first.orderNumber} Confirmed`,
          body:
            createdOrders.length > 1
              ? `Total K${(grandTotalNgwee / 100).toLocaleString('en-ZM')} split across ${createdOrders.length} independent seller orders in Protected Escrow.`
              : `Total K${(first.totalNgwee / 100).toLocaleString('en-ZM')}. Handover code: ${first.handoverCode}.`,
          linkHref: '/purchases',
        },
        client
      );

      return {
        id: first.id,
        orderNumber: first.orderNumber,
        totalNgwee: grandTotalNgwee,
        grandTotalNgwee,
        handoverCode: first.handoverCode,
        paymentStatus: first.paymentStatus,
        paymentReference: first.paymentReference,
        checkoutGroupId,
        checkoutGroupRef,
        sellerCount: createdOrders.length,
        orders: createdOrders,
        bozProtectedLive: isPrepaid && config.protectedPaymentLive,
      };
    });

    res.status(201).json({
      success: true,
      message:
        created.sellerCount > 1
          ? `Split checkout ${created.checkoutGroupRef} placed across ${created.sellerCount} sellers.`
          : `Order ${created.orderNumber} placed successfully.`,
      correlationId: req.correlationId,
      data: created,
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/confirm-delivery', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const orderId = String(req.params.id);

    const upd = await query<{ id: string; order_number: string }>(
      `UPDATE orders
       SET status = 'completed',
           payment_status = CASE WHEN payment_status = 'pending_direct_settlement' THEN 'paid_at_collection' ELSE payment_status END,
           delivered_at = COALESCE(delivered_at, NOW()),
           tracking_note = 'Buyer confirmed item received and inspected.',
           updated_at = NOW()
       WHERE id = $1::uuid AND buyer_id = $2
         AND status IN ('placed', 'awaiting_handover', 'in_transit', 'ready_for_pickup', 'delivered')
       RETURNING id, order_number`,
      [orderId, userId]
    );
    if (!upd.rows[0]) {
      throw new AppError(404, 'ORDER_NOT_ELIGIBLE', 'Order not found or cannot be confirmed in its current state.');
    }

    res.json({
      success: true,
      message: `Order ${upd.rows[0].order_number} marked as completed.`,
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: 'completed' },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/feedback', authenticateRequired, async (req, res, next) => {
  try {
    const input = orderFeedbackSchema.parse(req.body);
    const userId = req.authUser!.id;
    const orderId = String(req.params.id);

    const upd = await query<{ id: string }>(
      `UPDATE orders
       SET buyer_review_rating = $1,
           buyer_review_comment = $2,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE id = $3::uuid AND buyer_id = $4 AND status IN ('delivered', 'completed')
       RETURNING id`,
      [input.rating, input.comment, orderId, userId]
    );
    if (!upd.rows[0]) {
      throw new AppError(404, 'ORDER_NOT_ELIGIBLE', 'Feedback can only be left on delivered or completed purchases.');
    }

    res.json({
      success: true,
      message: 'Thank you! Your seller feedback has been recorded.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, rating: input.rating },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/return-request', authenticateRequired, async (req, res, next) => {
  try {
    const input = orderReturnRequestSchema.parse(req.body);
    const userId = req.authUser!.id;
    const orderId = String(req.params.id);

    const upd = await query<{ id: string }>(
      `UPDATE orders
       SET status = 'return_requested',
           return_reason = $1,
           tracking_note = 'Return request opened by buyer; awaiting SecureTrade resolution.',
           updated_at = NOW()
       WHERE id = $2::uuid AND buyer_id = $3 AND status IN ('delivered', 'completed', 'ready_for_pickup')
       RETURNING id`,
      [input.reason, orderId, userId]
    );
    if (!upd.rows[0]) {
      throw new AppError(404, 'ORDER_NOT_ELIGIBLE', 'Order not eligible for a return request.');
    }

    res.json({
      success: true,
      message: 'Return request submitted. Our SecureTrade team will review and follow up.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: 'return_requested' },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/cancel', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const orderId = String(req.params.id);

    await withTransaction(async (client) => {
      const ordRes = await client.query<{ id: string }>(
        `UPDATE orders
         SET status = 'cancelled',
             tracking_note = 'Cancelled by buyer before handover.',
             updated_at = NOW()
         WHERE id = $1::uuid AND buyer_id = $2 AND status IN ('placed', 'awaiting_handover')
         RETURNING id`,
        [orderId, userId]
      );
      if (!ordRes.rows[0]) {
        throw new AppError(404, 'ORDER_NOT_CANCELLABLE', 'Order cannot be cancelled after dispatch or completion.');
      }

      const items = await client.query<{ listing_id: string | null; quantity: number }>(
        `SELECT listing_id, quantity FROM order_items WHERE order_id = $1`,
        [orderId]
      );
      for (const item of items.rows) {
        if (item.listing_id) {
          await client.query(
            `UPDATE listings
             SET quantity_available = quantity_available + $1,
                 status = CASE WHEN status = 'out_of_stock' THEN 'active' ELSE status END,
                 updated_at = NOW()
             WHERE id = $2`,
            [item.quantity, item.listing_id]
          );
        }
      }
    });

    res.json({
      success: true,
      message: 'Order cancelled and item stock restored.',
      correlationId: req.correlationId,
      data: { id: orderId, status: 'cancelled' },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Seller Sales Fulfilment + M5 Collection Desk + M5 Disputes + M4 Maker-Checker
// ============================================================================

ordersRouter.get('/sales', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isOps = hasPermission(actor.roles, 'config:manage') || actor.roles.includes('collection_agent');

    const rows = await query<{
      id: string;
      order_number: string;
      status: string;
      payment_status: string;
      fulfilment_method: string;
      total_ngwee: string;
      seller_proceeds_ngwee: string;
      handover_code: string | null;
      tracking_note: string | null;
      placed_at: Date;
      buyer_name: string;
      first_item_title: string | null;
    }>(
      `SELECT o.id, o.order_number, o.status, o.payment_status, o.fulfilment_method,
              o.total_ngwee::text, o.seller_proceeds_ngwee::text, o.handover_code, o.tracking_note, o.placed_at,
              COALESCE(bp.display_name, 'Verified Buyer') AS buyer_name,
              (SELECT oi.title_snapshot FROM order_items oi WHERE oi.order_id = o.id ORDER BY oi.created_at ASC LIMIT 1) AS first_item_title
       FROM orders o
       LEFT JOIN user_profiles bp ON bp.user_id = o.buyer_id
       WHERE ($1::boolean = TRUE OR o.seller_id = $2)
       ORDER BY o.placed_at DESC
       LIMIT 60`,
      [isOps, actor.id]
    );

    res.json({
      success: true,
      message: 'Seller sales retrieved.',
      correlationId: req.correlationId,
      data: {
        orders: rows.rows.map((r) => ({
          id: r.id,
          orderNumber: r.order_number,
          status: r.status,
          paymentStatus: r.payment_status,
          fulfilmentMethod: r.fulfilment_method,
          totalNgwee: Number(r.total_ngwee),
          sellerProceedsNgwee: Number(r.seller_proceeds_ngwee),
          handoverCode: r.handover_code,
          trackingNote: r.tracking_note,
          placedAt: r.placed_at,
          buyerName: r.buyer_name,
          firstItemTitle: r.first_item_title ?? 'Order item',
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/fulfilment-status', authenticateRequired, async (req, res, next) => {
  try {
    const input = sellerFulfilmentUpdateSchema.parse(req.body);
    const actor = req.authUser!;
    const isOps = hasPermission(actor.roles, 'config:manage');

    const upd = await query<{ id: string; order_number: string; buyer_id: string }>(
      `UPDATE orders
       SET status = $1,
           tracking_note = COALESCE($2, tracking_note),
           delivered_at = CASE WHEN $1 = 'delivered' THEN NOW() ELSE delivered_at END,
           updated_at = NOW()
       WHERE id = $3::uuid AND ($4::boolean = TRUE OR seller_id = $5)
       RETURNING id, order_number, buyer_id`,
      [input.status, input.trackingNote ?? null, req.params.id, isOps, actor.id]
    );
    if (!upd.rows[0]) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found or not owned by seller.');
    }

    await createNotification({
      userId: upd.rows[0].buyer_id,
      category: 'order',
      title: `Order ${upd.rows[0].order_number} Updated`,
      body: input.trackingNote || `Order status is now ${input.status.replaceAll('_', ' ')}.`,
      linkHref: '/purchases',
    });

    res.json({
      success: true,
      message: `Order ${upd.rows[0].order_number} updated to ${input.status}.`,
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: input.status },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/desk-handover', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      !actor.roles.includes('collection_agent') &&
      !actor.roles.includes('superadmin') &&
      !hasPermission(actor.roles, 'config:manage')
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Collection Agent or Administrator role is required.');
    }
    const input = deskHandoverSchema.parse(req.body);

    const result = await withTransaction(async (client) => {
      const ordRes = await client.query<{
        id: string;
        order_number: string;
        buyer_id: string;
        handover_code: string | null;
      }>(`SELECT id, order_number, buyer_id, handover_code FROM orders WHERE id = $1::uuid FOR UPDATE`, [
        req.params.id,
      ]);
      const ord = ordRes.rows[0];
      if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');

      const codeMatches =
        Boolean(ord.handover_code) &&
        ord.handover_code!.trim().toUpperCase() === input.handoverCode.trim().toUpperCase();
      if (!codeMatches) {
        throw new AppError(400, 'INVALID_HANDOVER_CODE', 'Handover code does not match this order.');
      }

      await client.query(
        `INSERT INTO handover_inspections (order_id, agent_user_id, handover_code_verified, inspection_outcome, serial_number_checked, notes)
         VALUES ($1, $2, TRUE, $3, $4, $5)`,
        [ord.id, actor.id, input.inspectionOutcome, input.serialNumberChecked ?? null, input.notes]
      );

      const nextStatus = input.inspectionOutcome === 'passed' ? 'completed' : 'return_requested';
      await client.query(
        `UPDATE orders
         SET status = $1,
             payment_status = CASE WHEN $1 = 'completed' AND payment_status = 'pending_direct_settlement' THEN 'paid_at_collection' ELSE payment_status END,
             delivered_at = CASE WHEN $1 = 'completed' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
             tracking_note = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [nextStatus, `Desk inspection (${input.inspectionOutcome}): ${input.notes}`, ord.id]
      );

      await createNotification(
        {
          userId: ord.buyer_id,
          category: 'order',
          title: `Desk Handover Recorded (${ord.order_number})`,
          body: `Inspection outcome: ${input.inspectionOutcome}. ${input.notes}`,
          linkHref: '/purchases',
        },
        client
      );

      return { orderId: ord.id, orderNumber: ord.order_number, status: nextStatus };
    });

    res.json({
      success: true,
      message: `Handover code verified and inspection recorded for ${result.orderNumber}.`,
      correlationId: req.correlationId,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/disputes', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isOps =
      hasPermission(actor.roles, 'dispute:adjudicate') ||
      hasPermission(actor.roles, 'dispute:appeal_adjudicate') ||
      hasPermission(actor.roles, 'config:manage');

    const rows = await query<{
      id: string;
      order_id: string;
      order_number: string;
      category: string;
      description: string;
      status: string;
      resolution_note: string | null;
      opener_name: string;
      created_at: Date;
    }>(
      `SELECT d.id, d.order_id, o.order_number, d.category, d.description, d.status, d.resolution_note,
              COALESCE(op.display_name, 'Member') AS opener_name, d.created_at
       FROM disputes d
       INNER JOIN orders o ON o.id = d.order_id
       LEFT JOIN user_profiles op ON op.user_id = d.opened_by_user_id
       WHERE ($1::boolean = TRUE OR d.opened_by_user_id = $2 OR d.respondent_user_id = $2)
       ORDER BY d.created_at DESC
       LIMIT 50`,
      [isOps, actor.id]
    );

    res.json({
      success: true,
      message: 'Disputes retrieved.',
      correlationId: req.correlationId,
      data: {
        disputes: rows.rows.map((r) => ({
          id: r.id,
          orderId: r.order_id,
          orderNumber: r.order_number,
          category: r.category,
          description: r.description,
          status: r.status,
          resolutionNote: r.resolution_note,
          openerName: r.opener_name,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/disputes', authenticateRequired, async (req, res, next) => {
  try {
    const input = openDisputeSchema.parse(req.body);
    const actor = req.authUser!;

    const ordRes = await query<{ id: string; order_number: string; buyer_id: string; seller_id: string }>(
      `SELECT id, order_number, buyer_id, seller_id FROM orders WHERE id = $1::uuid`,
      [req.params.id]
    );
    const ord = ordRes.rows[0];
    if (!ord || (ord.buyer_id !== actor.id && ord.seller_id !== actor.id)) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }

    const respondentId = ord.buyer_id === actor.id ? ord.seller_id : ord.buyer_id;
    const ins = await query<{ id: string }>(
      `INSERT INTO disputes (order_id, opened_by_user_id, respondent_user_id, category, description, status)
       VALUES ($1, $2, $3, $4, $5, 'open')
       RETURNING id`,
      [ord.id, actor.id, respondentId, input.category, input.description]
    );

    await createNotification({
      userId: respondentId,
      category: 'order',
      title: `Dispute Opened on ${ord.order_number}`,
      body: input.description.slice(0, 120),
      linkHref: '/ops/operations',
    });

    res.status(201).json({
      success: true,
      message: 'Dispute opened and queued for independent SecureTrade adjudication.',
      correlationId: req.correlationId,
      data: { disputeId: ins.rows[0]!.id, status: 'open' },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/disputes/:disputeId/resolve', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (!hasPermission(actor.roles, 'dispute:adjudicate') && !hasPermission(actor.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Dispute Officer privileges required.');
    }
    const input = resolveDisputeSchema.parse(req.body);

    const upd = await query<{ id: string; order_id: string; opened_by_user_id: string }>(
      `UPDATE disputes
       SET status = $1, dispute_officer_id = $2, resolution_note = $3, updated_at = NOW()
       WHERE id = $4::uuid
       RETURNING id, order_id, opened_by_user_id`,
      [input.status, actor.id, input.resolutionNote, req.params.disputeId]
    );
    if (!upd.rows[0]) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found.');

    await createNotification({
      userId: upd.rows[0].opened_by_user_id,
      category: 'order',
      title: 'Dispute Resolution Recorded',
      body: input.resolutionNote,
      linkHref: '/purchases',
    });

    res.json({
      success: true,
      message: `Dispute resolved: ${input.status}.`,
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: input.status },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/finance/settlements', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      !hasPermission(actor.roles, 'finance:reconcile') &&
      !hasPermission(actor.roles, 'config:manage')
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Finance or Administrator privileges required.');
    }

    const rows = await query<{
      id: string;
      order_id: string;
      order_number: string;
      proposal_type: string;
      amount_ngwee: string;
      status: string;
      proposer_user_id: string;
      proposer_name: string;
      proposer_note: string;
      approver_note: string | null;
      created_at: Date;
    }>(
      `SELECT sp.id, sp.order_id, o.order_number, sp.proposal_type, sp.amount_ngwee::text,
              sp.status, sp.proposer_user_id, COALESCE(pp.display_name, 'Finance') AS proposer_name,
              sp.proposer_note, sp.approver_note, sp.created_at
       FROM settlement_proposals sp
       INNER JOIN orders o ON o.id = sp.order_id
       LEFT JOIN user_profiles pp ON pp.user_id = sp.proposer_user_id
       ORDER BY sp.created_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      message: 'Settlement proposals retrieved.',
      correlationId: req.correlationId,
      data: {
        proposals: rows.rows.map((r) => ({
          id: r.id,
          orderId: r.order_id,
          orderNumber: r.order_number,
          proposalType: r.proposal_type,
          amountNgwee: Number(r.amount_ngwee),
          status: r.status,
          proposerName: r.proposer_name,
          isSelfProposed: r.proposer_user_id === actor.id,
          proposerNote: r.proposer_note,
          approverNote: r.approver_note,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/settlement-proposal', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      !hasPermission(actor.roles, 'finance:propose_settlement') &&
      !hasPermission(actor.roles, 'config:manage')
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Finance Reconciler privileges required.');
    }
    const input = createSettlementProposalSchema.parse(req.body);

    const ordRes = await query<{ id: string; seller_proceeds_ngwee: string; total_ngwee: string }>(
      `SELECT id, seller_proceeds_ngwee::text, total_ngwee::text FROM orders WHERE id = $1::uuid`,
      [req.params.id]
    );
    const ord = ordRes.rows[0];
    if (!ord) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');

    const amountNgwee =
      input.proposalType === 'seller_settlement' ? Number(ord.seller_proceeds_ngwee) : Number(ord.total_ngwee);

    const ins = await query<{ id: string }>(
      `INSERT INTO settlement_proposals (order_id, proposal_type, amount_ngwee, proposer_user_id, proposer_note, is_sandbox)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id`,
      [ord.id, input.proposalType, amountNgwee, actor.id, input.proposerNote]
    );

    res.status(201).json({
      success: true,
      message: 'Settlement proposal created. A second Finance Approver (checker) must approve release.',
      correlationId: req.correlationId,
      data: { proposalId: ins.rows[0]!.id, amountNgwee, status: 'pending_approval' },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/finance/settlements/:proposalId/approve', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const input = approveSettlementProposalSchema.parse(req.body);

    const propRes = await query<{ id: string; order_id: string; proposal_type: string; proposer_user_id: string }>(
      `SELECT id, order_id, proposal_type, proposer_user_id FROM settlement_proposals WHERE id = $1::uuid`,
      [req.params.proposalId]
    );
    const prop = propRes.rows[0];
    if (!prop) throw new AppError(404, 'PROPOSAL_NOT_FOUND', 'Settlement proposal not found.');

    const mc = canApproveSettlement({
      approverUserId: actor.id,
      approverRoles: actor.roles,
      proposerUserId: prop.proposer_user_id,
    });
    if (!mc.allowed) {
      throw new AppError(
        403,
        mc.reason ?? 'MAKER_CHECKER_VIOLATION',
        'Maker-checker policy prohibits approving your own settlement proposal or lacks Settlement Approver role.'
      );
    }

    const nextStatus = input.decision === 'approve' ? 'approved_executed' : 'rejected';
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE settlement_proposals
         SET status = $1, approver_user_id = $2, approver_note = $3, decided_at = NOW()
         WHERE id = $4`,
        [nextStatus, actor.id, input.approverNote, prop.id]
      );
      if (input.decision === 'approve') {
        await client.query(
          `UPDATE orders SET payment_status = $1, updated_at = NOW() WHERE id = $2`,
          [prop.proposal_type === 'seller_settlement' ? 'released' : 'refunded', prop.order_id]
        );
      }
    });

    res.json({
      success: true,
      message: `Settlement proposal ${nextStatus}.`,
      correlationId: req.correlationId,
      data: { id: prop.id, status: nextStatus },
    });
  } catch (err) {
    next(err);
  }
});
