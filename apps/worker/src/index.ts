import 'dotenv/config';
import crypto from 'node:crypto';
import { Pool } from 'pg';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://zambid_dev:zambid_dev_local_only@127.0.0.1:5444/zambid_dev';

const pool = new Pool({ connectionString: databaseUrl, max: 5 });
const POLL_INTERVAL_MS = 5_000;
const MAX_ATTEMPTS = 5;
let stopping = false;

async function processOutboxBatch(): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<{
      id: string;
      event_type: string;
      aggregate_type: string;
      aggregate_id: string;
      attempts: number;
    }>(
      `SELECT id, event_type, aggregate_type, aggregate_id, attempts
       FROM outbox_events
       WHERE status = 'pending' AND next_attempt_at <= NOW()
       ORDER BY created_at ASC
       LIMIT 10
       FOR UPDATE SKIP LOCKED`
    );

    for (const evt of res.rows) {
      try {
        console.log(
          JSON.stringify({
            level: 'info',
            ts: new Date().toISOString(),
            worker: 'outbox',
            eventType: evt.event_type,
            aggregateType: evt.aggregate_type,
            aggregateId: evt.aggregate_id,
          })
        );
        await client.query(
          `UPDATE outbox_events SET status = 'processed', processed_at = NOW(), attempts = attempts + 1 WHERE id = $1`,
          [evt.id]
        );
      } catch (err) {
        const nextAttempts = evt.attempts + 1;
        const nextStatus = nextAttempts >= MAX_ATTEMPTS ? 'dead_letter' : 'pending';
        await client.query(
          `UPDATE outbox_events
           SET status = $2, attempts = $3, last_error = $4,
               next_attempt_at = NOW() + ($3 * INTERVAL '30 seconds')
           WHERE id = $1`,
          [evt.id, nextStatus, nextAttempts, err instanceof Error ? err.message.slice(0, 500) : 'unknown']
        );
      }
    }

    await client.query('COMMIT');
    return res.rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[worker] batch error:', err);
    return 0;
  } finally {
    client.release();
  }
}

async function closeExpiredAuctions(): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expiredRes = await client.query<{
      id: string;
      seller_id: string;
      district_id: string;
      pickup_point_id: string | null;
      slug: string;
      title: string;
      condition: string;
      image_url: string | null;
    }>(
      `SELECT l.id, l.seller_id, l.district_id, l.pickup_point_id, l.slug, l.title, l.condition,
              (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
       FROM listings l
       WHERE l.status = 'active'
         AND l.listing_type = 'auction_bid'
         AND l.auction_ends_at IS NOT NULL
         AND l.auction_ends_at <= NOW()
       LIMIT 10
       FOR UPDATE SKIP LOCKED`
    );

    for (const listing of expiredRes.rows) {
      const topBidRes = await client.query<{ bidder_id: string; amount_ngwee: string }>(
        `SELECT bidder_id, amount_ngwee::text
         FROM listing_bids
         WHERE listing_id = $1
         ORDER BY amount_ngwee DESC, created_at ASC
         LIMIT 1`,
        [listing.id]
      );

      const topBid = topBidRes.rows[0];
      if (!topBid) {
        await client.query(`UPDATE listings SET status = 'expired', updated_at = NOW() WHERE id = $1`, [listing.id]);
        continue;
      }

      const winningNgwee = Number(topBid.amount_ngwee);
      const commissionNgwee = Math.round((winningNgwee * 400) / 10000);
      const sellerProceedsNgwee = winningNgwee - commissionNgwee;
      const orderNumber = `ZB-${new Date().getUTCFullYear()}-${crypto.randomInt(10000, 99999)}`;
      const handoverCode = `ZB-${crypto.randomInt(1000, 9999)}`;

      const ordRes = await client.query<{ id: string }>(
        `INSERT INTO orders (
           order_number, buyer_id, seller_id, district_id, pickup_point_id,
           fulfilment_method, status, payment_status,
           item_subtotal_ngwee, delivery_fee_ngwee, platform_commission_ngwee,
           seller_proceeds_ngwee, total_ngwee, handover_code, tracking_note
         ) VALUES ($1,$2,$3,$4,$5,'pickup_inspection','awaiting_handover','pending_direct_settlement',$6,0,$7,$8,$6,$9,$10)
         RETURNING id`,
        [
          orderNumber,
          topBid.bidder_id,
          listing.seller_id,
          listing.district_id,
          listing.pickup_point_id,
          winningNgwee,
          commissionNgwee,
          sellerProceedsNgwee,
          handoverCode,
          'Auction won! Proceed to supervised inspection handover.',
        ]
      );

      await client.query(
        `INSERT INTO order_items (
           order_id, listing_id, listing_slug, title_snapshot, image_url_snapshot,
           condition_snapshot, unit_price_ngwee, quantity, line_total_ngwee
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,1,$7)`,
        [
          ordRes.rows[0]!.id,
          listing.id,
          listing.slug,
          listing.title,
          listing.image_url,
          listing.condition,
          winningNgwee,
        ]
      );

      await client.query(`UPDATE listings SET status = 'sold', quantity_available = 0, updated_at = NOW() WHERE id = $1`, [
        listing.id,
      ]);

      await client.query(
        `INSERT INTO notifications (user_id, category, title, body, link_href)
         VALUES ($1, 'bid', $2, $3, '/purchases')`,
        [
          topBid.bidder_id,
          `You won the auction: ${listing.title}`,
          `Winning bid K${(winningNgwee / 100).toLocaleString('en-ZM')}. Order ${orderNumber} · Handover code ${handoverCode}.`,
        ]
      );

      await client.query(
        `INSERT INTO notifications (user_id, category, title, body, link_href)
         VALUES ($1, 'order', $2, $3, '/seller/listings')`,
        [
          listing.seller_id,
          `Auction sold: ${listing.title}`,
          `Order ${orderNumber} created at K${(winningNgwee / 100).toLocaleString('en-ZM')}.`,
        ]
      );
    }

    await client.query('COMMIT');
    return expiredRes.rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[worker] auction close error:', err);
    return 0;
  } finally {
    client.release();
  }
}

async function loop() {
  console.log('[worker] ZamBid outbox & auction-closing worker started');
  while (!stopping) {
    await processOutboxBatch();
    await closeExpiredAuctions();
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  await pool.end();
  console.log('[worker] stopped');
}

process.on('SIGINT', () => {
  stopping = true;
});
process.on('SIGTERM', () => {
  stopping = true;
});

void loop();
