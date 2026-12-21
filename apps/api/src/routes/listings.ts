import crypto from 'node:crypto';
import { Router } from 'express';
import {
  createListingSchema,
  createOfferSchema,
  listingsQuerySchema,
  placeBidSchema,
  respondOfferSchema,
  updateListingSchema,
} from '@zambid/shared';
import { calculateOrderFeeAllocation, hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticateRequired, requireVerifiedTrader } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const listingsRouter = Router();

listingsRouter.get('/', async (req, res, next) => {
  try {
    const params = listingsQuerySchema.parse(req.query);
    const conditions: string[] = [`l.status = 'active'`];
    const values: unknown[] = [];

    if (params.q) {
      values.push(`%${params.q}%`);
      const idx = values.length;
      conditions.push(`(l.title ILIKE $${idx} OR l.description ILIKE $${idx})`);
    }
    if (params.category) {
      values.push(params.category);
      conditions.push(`c.slug = $${values.length}`);
    }
    if (params.district) {
      values.push(params.district.toUpperCase());
      conditions.push(`d.code = $${values.length}`);
    }
    if (params.condition) {
      values.push(params.condition);
      conditions.push(`l.condition = $${values.length}`);
    }
    if (params.listingType) {
      values.push(params.listingType);
      conditions.push(`l.listing_type = $${values.length}`);
    }
    if (params.minPriceNgwee !== undefined) {
      values.push(params.minPriceNgwee);
      conditions.push(`l.price_ngwee >= $${values.length}`);
    }
    if (params.maxPriceNgwee !== undefined) {
      values.push(params.maxPriceNgwee);
      conditions.push(`l.price_ngwee <= $${values.length}`);
    }
    if (params.inspectionEligible !== undefined) {
      values.push(params.inspectionEligible);
      conditions.push(`l.inspection_eligible = $${values.length}`);
    }

    const whereSql = conditions.join(' AND ');
    const orderBy =
      params.sort === 'price_asc'
        ? 'l.price_ngwee ASC, l.published_at DESC'
        : params.sort === 'price_desc'
          ? 'l.price_ngwee DESC, l.published_at DESC'
          : 'l.published_at DESC NULLS LAST, l.created_at DESC';

    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM listings l
       INNER JOIN categories c ON c.id = l.category_id
       INNER JOIN districts d ON d.id = l.district_id
       WHERE ${whereSql}`,
      values
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const offset = (params.page - 1) * params.pageSize;
    values.push(params.pageSize, offset);

    const listRes = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      condition: string;
      listing_type: string;
      price_ngwee: string;
      starting_bid_ngwee: string | null;
      current_bid_ngwee: string | null;
      bid_increment_ngwee: string;
      auction_ends_at: Date | null;
      min_offer_ngwee: string | null;
      bid_count: string;
      currency: string;
      quantity_available: number;
      inspection_eligible: boolean;
      protected_payment_eligible: boolean;
      is_synthetic: boolean;
      published_at: Date | null;
      category_slug: string;
      category_name: string;
      category_checkout_enabled: boolean;
      district_code: string;
      district_name: string;
      pickup_point_name: string | null;
      seller_id: string;
      seller_display_name: string;
      seller_verification_status: string;
      primary_image_url: string | null;
      primary_image_alt: string | null;
    }>(
      `SELECT l.id, l.slug, l.title, l.description, l.condition, l.listing_type,
              l.price_ngwee::text, l.starting_bid_ngwee::text, l.current_bid_ngwee::text,
              l.bid_increment_ngwee::text, l.auction_ends_at, l.min_offer_ngwee::text,
              (SELECT COUNT(*)::text FROM listing_bids lb WHERE lb.listing_id = l.id) AS bid_count,
              l.currency, l.quantity_available,
              l.inspection_eligible, l.protected_payment_eligible, l.is_synthetic, l.published_at,
              c.slug AS category_slug, c.name AS category_name, c.checkout_enabled AS category_checkout_enabled,
              d.code AS district_code, d.name AS district_name,
              pp.name AS pickup_point_name,
              u.id AS seller_id,
              up.display_name AS seller_display_name,
              u.verification_status AS seller_verification_status,
              (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS primary_image_url,
              (SELECT m.alt_text FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS primary_image_alt
       FROM listings l
       INNER JOIN categories c ON c.id = l.category_id
       INNER JOIN districts d ON d.id = l.district_id
       INNER JOIN users u ON u.id = l.seller_id
       INNER JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN pickup_points pp ON pp.id = l.pickup_point_id
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );

    res.json({
      success: true,
      message: 'Public listings retrieved.',
      correlationId: req.correlationId,
      data: {
        items: listRes.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          summary: r.description.slice(0, 180),
          condition: r.condition,
          listingType: r.listing_type,
          priceNgwee: Number(r.price_ngwee),
          startingBidNgwee: r.starting_bid_ngwee ? Number(r.starting_bid_ngwee) : null,
          currentBidNgwee: r.current_bid_ngwee ? Number(r.current_bid_ngwee) : null,
          bidIncrementNgwee: Number(r.bid_increment_ngwee ?? 5000),
          auctionEndsAt: r.auction_ends_at,
          minOfferNgwee: r.min_offer_ngwee ? Number(r.min_offer_ngwee) : null,
          bidCount: Number(r.bid_count ?? 0),
          currency: r.currency,
          quantityAvailable: r.quantity_available,
          inspectionEligible: r.inspection_eligible,
          // Never advertise Protected Payment as live unless provider gate is actually approved
          protectedPaymentAvailable: config.protectedPaymentLive && r.protected_payment_eligible,
          isSynthetic: r.is_synthetic,
          publishedAt: r.published_at,
          category: {
            slug: r.category_slug,
            name: r.category_name,
            checkoutEnabled: r.category_checkout_enabled,
          },
          location: {
            districtCode: r.district_code,
            districtName: r.district_name,
            pickupPointName: r.pickup_point_name,
          },
          seller: {
            id: r.seller_id,
            displayName: r.seller_display_name,
            identityVerifiedBadge: r.seller_verification_status === 'verified_active',
            isSynthetic: r.is_synthetic,
          },
          primaryMedia: r.primary_image_url
            ? { url: r.primary_image_url, altText: r.primary_image_alt ?? r.title }
            : null,
        })),
        pagination: {
          page: params.page,
          pageSize: params.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Authenticated seller's own listings management list (all non-removed statuses).
 */
listingsRouter.get('/mine', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const isMod =
      hasPermission(req.authUser!.roles, 'moderation:manage') ||
      hasPermission(req.authUser!.roles, 'config:manage');
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const result = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      condition: string;
      listing_type: string;
      status: string;
      price_ngwee: string;
      starting_bid_ngwee: string | null;
      current_bid_ngwee: string | null;
      bid_increment_ngwee: string;
      auction_ends_at: Date | null;
      min_offer_ngwee: string | null;
      quantity_available: number;
      inspection_eligible: boolean;
      category_slug: string;
      category_name: string;
      district_code: string;
      district_name: string;
      primary_image_url: string | null;
      updated_at: Date;
    }>(
      `SELECT l.id, l.slug, l.title, l.description, l.condition, l.listing_type, l.status,
              l.price_ngwee::text, l.starting_bid_ngwee::text, l.current_bid_ngwee::text,
              l.bid_increment_ngwee::text, l.auction_ends_at, l.min_offer_ngwee::text,
              l.quantity_available, l.inspection_eligible,
              c.slug AS category_slug, c.name AS category_name,
              d.code AS district_code, d.name AS district_name,
              (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS primary_image_url,
              l.updated_at
       FROM listings l
       INNER JOIN categories c ON c.id = l.category_id
       INNER JOIN districts d ON d.id = l.district_id
       WHERE l.status <> 'removed'
         AND ($1::boolean = TRUE OR l.seller_id = $2)
         AND ($3::text = '' OR l.title ILIKE '%' || $3 || '%' OR c.name ILIKE '%' || $3 || '%')
       ORDER BY l.updated_at DESC
       LIMIT 300`,
      [isMod, userId, q]
    );

    const listingIds = result.rows.map((r) => r.id);
    const mediaByListing = new Map<string, Array<{ id: string; url: string; altText: string }>>();
    if (listingIds.length > 0) {
      const mediaRows = await query<{ id: string; listing_id: string; url: string; alt_text: string }>(
        `SELECT id, listing_id, url, alt_text
         FROM listing_media
         WHERE listing_id = ANY($1::uuid[])
         ORDER BY sort_order ASC`,
        [listingIds]
      );
      for (const m of mediaRows.rows) {
        const arr = mediaByListing.get(m.listing_id) ?? [];
        arr.push({ id: m.id, url: m.url, altText: m.alt_text });
        mediaByListing.set(m.listing_id, arr);
      }
    }

    res.json({
      success: true,
      message: 'Seller listings retrieved.',
      correlationId: req.correlationId,
      data: {
        items: result.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          description: r.description,
          condition: r.condition,
          listingType: r.listing_type,
          status: r.status,
          priceNgwee: Number(r.price_ngwee),
          startingBidNgwee: r.starting_bid_ngwee ? Number(r.starting_bid_ngwee) : null,
          currentBidNgwee: r.current_bid_ngwee ? Number(r.current_bid_ngwee) : null,
          bidIncrementNgwee: Number(r.bid_increment_ngwee ?? 5000),
          auctionEndsAt: r.auction_ends_at,
          minOfferNgwee: r.min_offer_ngwee ? Number(r.min_offer_ngwee) : null,
          quantityAvailable: r.quantity_available,
          inspectionEligible: r.inspection_eligible,
          categorySlug: r.category_slug,
          categoryName: r.category_name,
          districtCode: r.district_code,
          districtName: r.district_name,
          primaryImageUrl: r.primary_image_url,
          media: mediaByListing.get(r.id) ?? [],
          updatedAt: r.updated_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Incoming offers received by the authenticated seller (or moderator/admin).
 */
listingsRouter.get('/offers/incoming', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const rows = await query<{
      id: string;
      listing_id: string;
      listing_title: string;
      listing_slug: string;
      listing_price_ngwee: string;
      buyer_display_name: string;
      offer_amount_ngwee: string;
      counter_amount_ngwee: string | null;
      quantity: number;
      status: string;
      buyer_message: string | null;
      seller_note: string | null;
      expires_at: Date;
      created_at: Date;
    }>(
      `SELECT o.id, o.listing_id, l.title AS listing_title, l.slug AS listing_slug,
              l.price_ngwee::text AS listing_price_ngwee,
              COALESCE(bp.display_name, 'Verified Buyer') AS buyer_display_name,
              o.offer_amount_ngwee::text, o.counter_amount_ngwee::text,
              o.quantity, o.status, o.buyer_message, o.seller_note, o.expires_at, o.created_at
       FROM listing_offers o
       INNER JOIN listings l ON l.id = o.listing_id
       LEFT JOIN user_profiles bp ON bp.user_id = o.buyer_id
       WHERE ($1::boolean = TRUE OR o.seller_id = $2)
       ORDER BY o.created_at DESC
       LIMIT 50`,
      [isAdmin, actor.id]
    );

    res.json({
      success: true,
      message: 'Incoming offers retrieved.',
      correlationId: req.correlationId,
      data: {
        offers: rows.rows.map((r) => ({
          id: r.id,
          listingId: r.listing_id,
          listingTitle: r.listing_title,
          listingSlug: r.listing_slug,
          listingPriceNgwee: Number(r.listing_price_ngwee),
          buyerName: r.buyer_display_name,
          offerAmountNgwee: Number(r.offer_amount_ngwee),
          counterAmountNgwee: r.counter_amount_ngwee ? Number(r.counter_amount_ngwee) : null,
          quantity: r.quantity,
          status: r.status,
          buyerMessage: r.buyer_message,
          sellerNote: r.seller_note,
          expiresAt: r.expires_at,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

listingsRouter.post('/offers/:offerId/respond', authenticateRequired, async (req, res, next) => {
  try {
    const input = respondOfferSchema.parse(req.body);
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const result = await withTransaction(async (client) => {
      const offerRes = await client.query<{
        id: string;
        listing_id: string;
        buyer_id: string;
        seller_id: string;
        offer_amount_ngwee: string;
        quantity: number;
        status: string;
      }>(
        `SELECT id, listing_id, buyer_id, seller_id, offer_amount_ngwee::text, quantity, status
         FROM listing_offers WHERE id = $1::uuid FOR UPDATE`,
        [req.params.offerId]
      );
      const offer = offerRes.rows[0];
      if (!offer) throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
      if (!isAdmin && offer.seller_id !== actor.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only the listing seller can respond to this offer.');
      }
      if (offer.status !== 'pending' && offer.status !== 'countered') {
        throw new AppError(400, 'OFFER_CLOSED', 'This offer has already been resolved.');
      }

      if (input.action === 'decline') {
        await client.query(
          `UPDATE listing_offers SET status = 'declined', seller_note = $1, updated_at = NOW() WHERE id = $2`,
          [input.sellerNote ?? null, offer.id]
        );
        return { status: 'declined', orderNumber: null };
      }

      if (input.action === 'counter') {
        if (!input.counterAmountNgwee) {
          throw new AppError(400, 'COUNTER_AMOUNT_REQUIRED', 'Enter a counter-offer amount in ZMW.');
        }
        await client.query(
          `UPDATE listing_offers SET status = 'countered', counter_amount_ngwee = $1, seller_note = $2, updated_at = NOW() WHERE id = $3`,
          [input.counterAmountNgwee, input.sellerNote ?? null, offer.id]
        );
        return { status: 'countered', orderNumber: null };
      }

      // Accept offer -> mark accepted + create confirmed order snapshot for buyer
      const lRes = await client.query<{
        id: string;
        slug: string;
        title: string;
        condition: string;
        district_id: string;
        pickup_point_id: string | null;
        quantity_available: number;
        image_url: string | null;
      }>(
        `SELECT l.id, l.slug, l.title, l.condition, l.district_id, l.pickup_point_id, l.quantity_available,
                (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
         FROM listings l WHERE l.id = $1 FOR UPDATE`,
        [offer.listing_id]
      );
      const listing = lRes.rows[0];
      if (!listing || listing.quantity_available < offer.quantity) {
        throw new AppError(409, 'INSUFFICIENT_STOCK', 'Not enough stock left to accept this offer.');
      }

      const unitPriceNgwee = Number(offer.offer_amount_ngwee);
      const subtotalNgwee = unitPriceNgwee * offer.quantity;
      const fees = calculateOrderFeeAllocation(subtotalNgwee, 0);
      const orderNumber = `ZB-${new Date().getUTCFullYear()}-${crypto.randomInt(10000, 99999)}`;
      const handoverCode = `ZB-${crypto.randomInt(1000, 9999)}`;

      await client.query(
        `UPDATE listing_offers SET status = 'accepted', seller_note = $1, updated_at = NOW() WHERE id = $2`,
        [input.sellerNote ?? 'Offer accepted by seller.', offer.id]
      );
      await client.query(
        `UPDATE listings
         SET quantity_available = quantity_available - $1,
             status = CASE WHEN quantity_available - $1 <= 0 THEN 'out_of_stock' ELSE status END,
             updated_at = NOW()
         WHERE id = $2`,
        [offer.quantity, listing.id]
      );

      const ordRes = await client.query<{ id: string }>(
        `INSERT INTO orders (
           order_number, buyer_id, seller_id, district_id, pickup_point_id,
           fulfilment_method, status, payment_status,
           item_subtotal_ngwee, delivery_fee_ngwee, platform_commission_ngwee,
           seller_proceeds_ngwee, total_ngwee, handover_code, tracking_note
         ) VALUES ($1,$2,$3,$4,$5,'pickup_inspection','awaiting_handover','pending_direct_settlement',$6,0,$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          orderNumber,
          offer.buyer_id,
          offer.seller_id,
          listing.district_id,
          listing.pickup_point_id,
          fees.itemSubtotalNgwee,
          fees.platformCommissionNgwee,
          fees.sellerProceedsNgwee,
          fees.buyerTotalNgwee,
          handoverCode,
          'Accepted Make-an-Offer order. Awaiting seller handover for supervised inspection.',
        ]
      );

      await client.query(
        `INSERT INTO order_items (
           order_id, listing_id, listing_slug, title_snapshot, image_url_snapshot,
           condition_snapshot, unit_price_ngwee, quantity, line_total_ngwee
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          ordRes.rows[0]!.id,
          listing.id,
          listing.slug,
          listing.title,
          listing.image_url,
          listing.condition,
          unitPriceNgwee,
          offer.quantity,
          subtotalNgwee,
        ]
      );

      return { status: 'accepted', orderNumber };
    });

    res.json({
      success: true,
      message:
        result.status === 'accepted'
          ? `Offer accepted! Confirmed order ${result.orderNumber} created for buyer.`
          : `Offer marked as ${result.status}.`,
      correlationId: req.correlationId,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

listingsRouter.get('/:idOrSlug', async (req, res, next) => {
  try {
    const idOrSlug = String(req.params.idOrSlug ?? '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

    const result = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      condition: string;
      listing_type: string;
      price_ngwee: string;
      starting_bid_ngwee: string | null;
      current_bid_ngwee: string | null;
      bid_increment_ngwee: string;
      auction_ends_at: Date | null;
      min_offer_ngwee: string | null;
      currency: string;
      quantity_available: number;
      known_defects: string | null;
      warranty_terms: string | null;
      return_terms: string | null;
      inspection_eligible: boolean;
      protected_payment_eligible: boolean;
      is_synthetic: boolean;
      version: number;
      published_at: Date | null;
      category_slug: string;
      category_name: string;
      category_checkout_enabled: boolean;
      district_code: string;
      district_name: string;
      pickup_point_code: string | null;
      pickup_point_name: string | null;
      pickup_point_address: string | null;
      seller_id: string;
      seller_display_name: string;
      seller_verification_status: string;
    }>(
      `SELECT l.id, l.slug, l.title, l.description, l.condition, l.listing_type,
              l.price_ngwee::text, l.starting_bid_ngwee::text, l.current_bid_ngwee::text,
              l.bid_increment_ngwee::text, l.auction_ends_at, l.min_offer_ngwee::text,
              l.currency, l.quantity_available,
              l.known_defects, l.warranty_terms, l.return_terms,
              l.inspection_eligible, l.protected_payment_eligible, l.is_synthetic,
              l.version, l.published_at,
              c.slug AS category_slug, c.name AS category_name, c.checkout_enabled AS category_checkout_enabled,
              d.code AS district_code, d.name AS district_name,
              pp.code AS pickup_point_code, pp.name AS pickup_point_name, pp.address_summary AS pickup_point_address,
              u.id AS seller_id,
              up.display_name AS seller_display_name,
              u.verification_status AS seller_verification_status
       FROM listings l
       INNER JOIN categories c ON c.id = l.category_id
       INNER JOIN districts d ON d.id = l.district_id
       INNER JOIN users u ON u.id = l.seller_id
       INNER JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN pickup_points pp ON pp.id = l.pickup_point_id
       WHERE l.status = 'active' AND ${isUuid ? 'l.id = $1::uuid' : 'l.slug = $1'}`,
      [idOrSlug]
    );

    const row = result.rows[0];
    if (!row) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found or not publicly available.');
    }

    const mediaRes = await query<{ id: string; url: string; alt_text: string; sort_order: number }>(
      `SELECT id, url, alt_text, sort_order FROM listing_media WHERE listing_id = $1 ORDER BY sort_order ASC`,
      [row.id]
    );

    const bidsRes = await query<{
      id: string;
      amount_ngwee: string;
      created_at: Date;
      bidder_display_name: string;
    }>(
      `SELECT b.id, b.amount_ngwee::text, b.created_at,
              COALESCE(up.display_name, 'Verified Bidder') AS bidder_display_name
       FROM listing_bids b
       LEFT JOIN user_profiles up ON up.user_id = b.bidder_id
       WHERE b.listing_id = $1
       ORDER BY b.amount_ngwee DESC, b.created_at DESC
       LIMIT 15`,
      [row.id]
    );

    const priceNgwee = Number(row.price_ngwee);
    const feeEstimate = calculateOrderFeeAllocation(priceNgwee, 5_000);

    res.json({
      success: true,
      message: 'Listing details retrieved.',
      correlationId: req.correlationId,
      data: {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        condition: row.condition,
        listingType: row.listing_type,
        priceNgwee,
        startingBidNgwee: row.starting_bid_ngwee ? Number(row.starting_bid_ngwee) : null,
        currentBidNgwee: row.current_bid_ngwee ? Number(row.current_bid_ngwee) : null,
        bidIncrementNgwee: Number(row.bid_increment_ngwee ?? 5000),
        auctionEndsAt: row.auction_ends_at,
        minOfferNgwee: row.min_offer_ngwee ? Number(row.min_offer_ngwee) : null,
        bids: bidsRes.rows.map((b) => ({
          id: b.id,
          amountNgwee: Number(b.amount_ngwee),
          bidderName: b.bidder_display_name,
          createdAt: b.created_at,
        })),
        currency: row.currency,
        quantityAvailable: row.quantity_available,
        knownDefects: row.known_defects,
        warrantyTerms: row.warranty_terms,
        returnTerms: row.return_terms,
        inspectionEligible: row.inspection_eligible,
        protectedPaymentAvailable: config.protectedPaymentLive && row.protected_payment_eligible,
        protectionNotice: config.protectedPaymentLive
          ? 'Eligible for BoZ-authorised partner conditional payment protection.'
          : 'Protected Payment checkout is currently disabled pending Bank of Zambia-authorised payment partner approval. Supervised pickup inspection only when pilot launches.',
        isSynthetic: row.is_synthetic,
        version: row.version,
        publishedAt: row.published_at,
        category: {
          slug: row.category_slug,
          name: row.category_name,
          checkoutEnabled: row.category_checkout_enabled,
        },
        location: {
          districtCode: row.district_code,
          districtName: row.district_name,
          pickupPoint: row.pickup_point_code
            ? {
                code: row.pickup_point_code,
                name: row.pickup_point_name,
                addressSummary: row.pickup_point_address,
              }
            : null,
        },
        seller: {
          id: row.seller_id,
          displayName: row.seller_display_name,
          identityVerifiedBadge: row.seller_verification_status === 'verified_active',
          isSynthetic: row.is_synthetic,
        },
        media: mediaRes.rows.map((m) => ({
          id: m.id,
          url: m.url,
          altText: m.alt_text,
        })),
        feeEstimateWithStandardSolweziDelivery: feeEstimate,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Protected seller listing creation endpoint.
 * Enforces server-side authentication + fail-closed SecureTrade seller verification gate.
 */
listingsRouter.post('/', authenticateRequired, requireVerifiedTrader('sell'), async (req, res, next) => {
  try {
    const input = createListingSchema.parse(req.body);
    const userId = req.authUser!.id;

    const created = await withTransaction(async (client) => {
      const catRes = await client.query<{ id: string; checkout_enabled: boolean }>(
        `SELECT id, checkout_enabled FROM categories WHERE slug = $1 AND is_active = TRUE`,
        [input.categorySlug]
      );
      const category = catRes.rows[0];
      if (!category) {
        throw new AppError(400, 'INVALID_CATEGORY', 'Selected category does not exist or is inactive.');
      }

      const distRes = await client.query<{ id: string }>(
        `SELECT id FROM districts WHERE code = $1 AND is_active = TRUE`,
        [input.districtCode.toUpperCase()]
      );
      const district = distRes.rows[0];
      if (!district) {
        throw new AppError(400, 'INVALID_DISTRICT', 'Selected district is not active for listings.');
      }

      let pickupPointId: string | null = null;
      if (input.pickupPointCode) {
        const ppRes = await client.query<{ id: string }>(
          `SELECT id FROM pickup_points WHERE code = $1 AND is_active = TRUE`,
          [input.pickupPointCode.toUpperCase()]
        );
        pickupPointId = ppRes.rows[0]?.id ?? null;
      }

      const slugBase = input.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80);
      const slug = `${slugBase}-${crypto.randomBytes(4).toString('hex')}`;

      const listingType = category.checkout_enabled ? input.listingType : 'inquiry_only';
      const startingBidNgwee =
        listingType === 'auction_bid' ? (input.startingBidNgwee ?? input.priceNgwee) : null;
      const bidIncrementNgwee = input.bidIncrementNgwee ?? 5000;
      const auctionEndsAt =
        listingType === 'auction_bid'
          ? new Date(Date.now() + (input.auctionDurationHours ?? 72) * 60 * 60 * 1000)
          : null;
      const minOfferNgwee = listingType === 'offer_enabled' ? (input.minOfferNgwee ?? null) : null;

      const insertRes = await client.query<{ id: string; slug: string; status: string; listing_type: string }>(
        `INSERT INTO listings (
           seller_id, category_id, district_id, pickup_point_id, slug, title, description,
           condition, listing_type, status, price_ngwee, starting_bid_ngwee, bid_increment_ngwee,
           auction_ends_at, min_offer_ngwee, quantity_available,
           known_defects, warranty_terms, return_terms, inspection_eligible, is_synthetic
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'submitted',$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,FALSE)
         RETURNING id, slug, status, listing_type`,
        [
          userId,
          category.id,
          district.id,
          pickupPointId,
          slug,
          input.title,
          input.description,
          input.condition,
          listingType,
          input.priceNgwee,
          startingBidNgwee,
          bidIncrementNgwee,
          auctionEndsAt,
          minOfferNgwee,
          input.quantityAvailable,
          input.knownDefects ?? null,
          input.warrantyTerms ?? null,
          input.returnTerms ?? null,
          input.inspectionEligible ?? Boolean(pickupPointId),
        ]
      );

      const listing = insertRes.rows[0]!;

      const mediaItems =
        input.media && input.media.length > 0
          ? input.media
          : input.imageUrl && input.imageUrl.trim().length > 0
            ? [{ url: input.imageUrl.trim(), altText: input.imageAlt?.trim() || input.title }]
            : [];

      for (let i = 0; i < mediaItems.length; i += 1) {
        const item = mediaItems[i]!;
        await client.query(
          `INSERT INTO listing_media (listing_id, url, alt_text, mime_type, sort_order, exif_stripped)
           VALUES ($1, $2, $3, 'image/jpeg', $4, TRUE)`,
          [listing.id, item.url.trim(), item.altText?.trim() || input.title, i]
        );
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'listing.submitted', 'listing', $3, $4, $5::jsonb)`,
        [
          userId,
          req.authUser!.roles[0] ?? 'verified_individual_seller',
          listing.id,
          req.correlationId,
          JSON.stringify({ categorySlug: input.categorySlug, priceNgwee: input.priceNgwee }),
        ]
      );

      await client.query(
        `INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload_json, idempotency_key)
         VALUES ('listing.submitted', 'listing', $1, $2::jsonb, $3)`,
        [
          listing.id,
          JSON.stringify({ listingId: listing.id, sellerId: userId, status: listing.status }),
          `listing.submitted:${listing.id}`,
        ]
      );

      return listing;
    });

    res.status(201).json({
      success: true,
      message: 'Listing submitted for moderation review.',
      correlationId: req.correlationId,
      data: created,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Update an existing listing (owner or moderator/config_admin).
 */
listingsRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const input = updateListingSchema.parse(req.body);
    const actor = req.authUser!;
    const isMod =
      hasPermission(actor.roles, 'moderation:manage') ||
      hasPermission(actor.roles, 'config:manage');

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query<{ id: string; seller_id: string; status: string }>(
        `SELECT id, seller_id, status FROM listings WHERE id = $1::uuid`,
        [req.params.id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
      }
      if (!isMod && existing.seller_id !== actor.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only edit your own listings.');
      }

      let categoryId: string | null = null;
      if (input.categorySlug) {
        const catRes = await client.query<{ id: string }>(
          `SELECT id FROM categories WHERE slug = $1 AND is_active = TRUE`,
          [input.categorySlug]
        );
        if (!catRes.rows[0]) throw new AppError(400, 'INVALID_CATEGORY', 'Invalid category.');
        categoryId = catRes.rows[0].id;
      }

      let districtId: string | null = null;
      if (input.districtCode) {
        const distRes = await client.query<{ id: string }>(
          `SELECT id FROM districts WHERE code = $1 AND is_active = TRUE`,
          [input.districtCode.toUpperCase()]
        );
        if (!distRes.rows[0]) throw new AppError(400, 'INVALID_DISTRICT', 'Invalid district.');
        districtId = distRes.rows[0].id;
      }

      const nextAuctionEndsAt =
        input.listingType === 'auction_bid' && input.auctionDurationHours
          ? new Date(Date.now() + input.auctionDurationHours * 60 * 60 * 1000)
          : null;

      const updRes = await client.query<{ id: string; slug: string; title: string; status: string; price_ngwee: string }>(
        `UPDATE listings
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             category_id = COALESCE($3, category_id),
             district_id = COALESCE($4, district_id),
             condition = COALESCE($5, condition),
             listing_type = COALESCE($6, listing_type),
             price_ngwee = COALESCE($7, price_ngwee),
             starting_bid_ngwee = COALESCE($8, starting_bid_ngwee),
             bid_increment_ngwee = COALESCE($9, bid_increment_ngwee),
             auction_ends_at = COALESCE($10, auction_ends_at),
             min_offer_ngwee = COALESCE($11, min_offer_ngwee),
             quantity_available = COALESCE($12, quantity_available),
             known_defects = COALESCE($13, known_defects),
             warranty_terms = COALESCE($14, warranty_terms),
             return_terms = COALESCE($15, return_terms),
             inspection_eligible = COALESCE($16, inspection_eligible),
             status = COALESCE($17, status),
             published_at = CASE WHEN $17 = 'active' AND published_at IS NULL THEN NOW() ELSE published_at END,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $18::uuid
         RETURNING id, slug, title, status, price_ngwee::text`,
        [
          input.title ?? null,
          input.description ?? null,
          categoryId,
          districtId,
          input.condition ?? null,
          input.listingType ?? null,
          input.priceNgwee ?? null,
          input.startingBidNgwee ?? null,
          input.bidIncrementNgwee ?? null,
          nextAuctionEndsAt,
          input.minOfferNgwee ?? null,
          input.quantityAvailable ?? null,
          input.knownDefects ?? null,
          input.warrantyTerms ?? null,
          input.returnTerms ?? null,
          input.inspectionEligible ?? null,
          input.status ?? null,
          existing.id,
        ]
      );

      if (input.media && input.media.length > 0) {
        const existingMediaRows = await client.query<{ id: string; url: string }>(
          `SELECT id, url FROM listing_media WHERE listing_id = $1`,
          [existing.id]
        );
        const byUrl = new Map(existingMediaRows.rows.map((m) => [m.url, m.id]));
        for (let i = 0; i < input.media.length; i += 1) {
          const item = input.media[i]!;
          const existingId = byUrl.get(item.url);
          if (existingId) {
            await client.query(
              `UPDATE listing_media SET sort_order = $1, alt_text = COALESCE($2, alt_text) WHERE id = $3`,
              [i, item.altText ?? input.title ?? null, existingId]
            );
          } else {
            await client.query(
              `INSERT INTO listing_media (listing_id, url, alt_text, mime_type, sort_order, exif_stripped)
               VALUES ($1, $2, $3, 'image/jpeg', $4, TRUE)`,
              [existing.id, item.url.trim(), item.altText ?? input.title ?? 'Listing photo', i]
            );
          }
        }
      } else if (input.imageUrl && input.imageUrl.trim().length > 0) {
        const existingMedia = await client.query<{ id: string }>(
          `SELECT id FROM listing_media WHERE listing_id = $1 AND sort_order = 0 LIMIT 1`,
          [existing.id]
        );
        if (existingMedia.rows[0]) {
          await client.query(
            `UPDATE listing_media SET url = $1, alt_text = COALESCE($2, alt_text) WHERE id = $3`,
            [input.imageUrl.trim(), input.imageAlt ?? input.title ?? null, existingMedia.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO listing_media (listing_id, url, alt_text, mime_type, sort_order, exif_stripped)
             VALUES ($1, $2, $3, 'image/jpeg', 0, TRUE)`,
            [existing.id, input.imageUrl.trim(), input.imageAlt ?? input.title ?? 'Listing photo']
          );
        }
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'listing.updated', 'listing', $3::text, $4, $5::jsonb)`,
        [actor.id, actor.roles[0] ?? 'verified_individual_seller', existing.id, req.correlationId, JSON.stringify(input)]
      );

      return updRes.rows[0]!;
    });

    res.json({
      success: true,
      message: 'Listing updated successfully.',
      correlationId: req.correlationId,
      data: {
        id: updated.id,
        slug: updated.slug,
        title: updated.title,
        status: updated.status,
        priceNgwee: Number(updated.price_ngwee),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Soft-delete a listing (sets status = 'removed' to preserve audit & data integrity).
 */
listingsRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isMod =
      hasPermission(actor.roles, 'moderation:manage') ||
      hasPermission(actor.roles, 'config:manage');

    const removed = await withTransaction(async (client) => {
      const existingRes = await client.query<{ id: string; seller_id: string }>(
        `SELECT id, seller_id FROM listings WHERE id = $1::uuid`,
        [req.params.id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
      }
      if (!isMod && existing.seller_id !== actor.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only remove your own listings.');
      }

      await client.query(
        `UPDATE listings SET status = 'removed', updated_at = NOW() WHERE id = $1::uuid`,
        [existing.id]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'listing.removed', 'listing', $3::text, $4, '{}'::jsonb)`,
        [actor.id, actor.roles[0] ?? 'verified_individual_seller', existing.id, req.correlationId]
      );

      return existing.id;
    });

    res.json({
      success: true,
      message: 'Listing archived and removed from public catalogue.',
      correlationId: req.correlationId,
      data: { id: removed, status: 'removed' },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Place a server-authoritative auction bid (verified buyers; self-bid prohibited; anti-sniping extension).
 */
listingsRouter.post('/:id/bids', authenticateRequired, requireVerifiedTrader('buy'), async (req, res, next) => {
  try {
    const input = placeBidSchema.parse(req.body);
    const bidderId = req.authUser!.id;

    const result = await withTransaction(async (client) => {
      const lRes = await client.query<{
        id: string;
        seller_id: string;
        status: string;
        listing_type: string;
        starting_bid_ngwee: string | null;
        current_bid_ngwee: string | null;
        bid_increment_ngwee: string;
        auction_ends_at: Date | null;
      }>(
        `SELECT id, seller_id, status, listing_type, starting_bid_ngwee::text,
                current_bid_ngwee::text, bid_increment_ngwee::text, auction_ends_at
         FROM listings WHERE id = $1::uuid FOR UPDATE`,
        [req.params.id]
      );
      const listing = lRes.rows[0];
      if (!listing || listing.status !== 'active') {
        throw new AppError(404, 'LISTING_UNAVAILABLE', 'Auction listing is not active.');
      }
      if (listing.listing_type !== 'auction_bid') {
        throw new AppError(400, 'NOT_AN_AUCTION', 'This listing is not configured for auction bidding.');
      }
      if (listing.seller_id === bidderId) {
        throw new AppError(403, 'SELF_BID_PROHIBITED', 'Sellers cannot bid on their own listings.');
      }
      if (listing.auction_ends_at && listing.auction_ends_at.getTime() <= Date.now()) {
        throw new AppError(400, 'AUCTION_ENDED', 'This auction has already ended.');
      }

      const startingBid = Number(listing.starting_bid_ngwee ?? 0);
      const currentBid = listing.current_bid_ngwee ? Number(listing.current_bid_ngwee) : null;
      const increment = Number(listing.bid_increment_ngwee ?? 5000);
      const minNextBid = currentBid !== null ? currentBid + increment : startingBid;

      if (input.amountNgwee < minNextBid) {
        throw new AppError(
          400,
          'BID_TOO_LOW',
          `Minimum next bid is K${(minNextBid / 100).toLocaleString('en-ZM')}.`,
          { minNextBidNgwee: minNextBid }
        );
      }

      const bidRes = await client.query<{ id: string; created_at: Date }>(
        `INSERT INTO listing_bids (listing_id, bidder_id, amount_ngwee)
         VALUES ($1, $2, $3)
         RETURNING id, created_at`,
        [listing.id, bidderId, input.amountNgwee]
      );

      // Anti-sniping: extend by 2 minutes if bid arrives within final 2 minutes
      let updatedEndsAt = listing.auction_ends_at;
      if (updatedEndsAt && updatedEndsAt.getTime() - Date.now() < 2 * 60 * 1000) {
        updatedEndsAt = new Date(Date.now() + 2 * 60 * 1000);
      }

      await client.query(
        `UPDATE listings SET current_bid_ngwee = $1, auction_ends_at = $2, updated_at = NOW() WHERE id = $3`,
        [input.amountNgwee, updatedEndsAt, listing.id]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'auction.bid_placed', 'listing', $3::text, $4, $5::jsonb)`,
        [
          bidderId,
          req.authUser!.roles[0] ?? 'verified_buyer',
          listing.id,
          req.correlationId,
          JSON.stringify({ amountNgwee: input.amountNgwee }),
        ]
      );

      return {
        bidId: bidRes.rows[0]!.id,
        amountNgwee: input.amountNgwee,
        auctionEndsAt: updatedEndsAt,
      };
    });

    res.status(201).json({
      success: true,
      message: 'Your bid is now the highest bid!',
      correlationId: req.correlationId,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Submit a "Make an Offer" negotiation proposal on an offer-enabled listing.
 */
listingsRouter.post('/:id/offers', authenticateRequired, requireVerifiedTrader('buy'), async (req, res, next) => {
  try {
    const input = createOfferSchema.parse(req.body);
    const buyerId = req.authUser!.id;

    const lRes = await query<{
      id: string;
      seller_id: string;
      status: string;
      listing_type: string;
      min_offer_ngwee: string | null;
      quantity_available: number;
    }>(
      `SELECT id, seller_id, status, listing_type, min_offer_ngwee::text, quantity_available
       FROM listings WHERE id = $1::uuid`,
      [req.params.id]
    );
    const listing = lRes.rows[0];
    if (!listing || listing.status !== 'active') {
      throw new AppError(404, 'LISTING_UNAVAILABLE', 'Listing is not active.');
    }
    if (listing.listing_type !== 'offer_enabled') {
      throw new AppError(400, 'OFFERS_NOT_ENABLED', 'Make an Offer is not enabled on this listing.');
    }
    if (listing.seller_id === buyerId) {
      throw new AppError(403, 'SELF_OFFER_PROHIBITED', 'Sellers cannot submit offers on their own listings.');
    }
    if (listing.quantity_available < input.quantity) {
      throw new AppError(409, 'INSUFFICIENT_STOCK', 'Requested quantity exceeds available stock.');
    }
    if (listing.min_offer_ngwee && input.offerAmountNgwee < Number(listing.min_offer_ngwee)) {
      throw new AppError(
        400,
        'OFFER_BELOW_MINIMUM',
        `Offer must be at least K${(Number(listing.min_offer_ngwee) / 100).toLocaleString('en-ZM')}.`
      );
    }

    const offerRes = await query<{ id: string; status: string; expires_at: Date }>(
      `INSERT INTO listing_offers (listing_id, buyer_id, seller_id, offer_amount_ngwee, quantity, buyer_message)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, status, expires_at`,
      [
        listing.id,
        buyerId,
        listing.seller_id,
        input.offerAmountNgwee,
        input.quantity,
        input.buyerMessage ?? null,
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Your offer has been sent to the seller (valid for 48 hours).',
      correlationId: req.correlationId,
      data: {
        offerId: offerRes.rows[0]!.id,
        status: offerRes.rows[0]!.status,
        expiresAt: offerRes.rows[0]!.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});
