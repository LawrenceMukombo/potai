import type pg from 'pg';
import { query } from '../db.js';
import { createNotification } from './notificationsService.js';

/**
 * Checks all active saved searches matching a newly published listing, property, or service
 * and dispatches live in-app notifications to subscribed users (excluding the seller/owner).
 */
export async function notifyMatchingSavedSearches(
  params: {
    scope: 'marketplace' | 'real_estate' | 'services';
    ownerUserId: string;
    title: string;
    description: string;
    categoryCode?: string | null;
    districtCode?: string | null;
    priceNgwee: number;
    linkHref: string;
  },
  client?: pg.PoolClient
): Promise<number> {
  const exec = client ? client.query.bind(client) : query;

  const matches = await exec<{ id: string; user_id: string; name: string }>(
    `SELECT id, user_id, name
     FROM saved_searches
     WHERE notify_enabled = TRUE
       AND scope = $1
       AND user_id <> $2::uuid
       AND (category_code IS NULL OR category_code = '' OR lower(category_code) = lower(COALESCE($3, '')))
       AND (district_code IS NULL OR district_code = '' OR upper(district_code) = upper(COALESCE($4, '')))
       AND (min_price_ngwee IS NULL OR $5::bigint >= min_price_ngwee)
       AND (max_price_ngwee IS NULL OR $5::bigint <= max_price_ngwee)
       AND (
         query_text IS NULL OR trim(query_text) = ''
         OR lower($6) LIKE '%' || lower(trim(query_text)) || '%'
         OR lower($7) LIKE '%' || lower(trim(query_text)) || '%'
       )
     LIMIT 100`,
    [
      params.scope,
      params.ownerUserId,
      params.categoryCode ?? null,
      params.districtCode ?? null,
      params.priceNgwee,
      params.title,
      params.description,
    ]
  );

  for (const s of matches.rows) {
    await createNotification(
      {
        userId: s.user_id,
        category: 'system',
        title: `New Match for "${s.name}"`,
        body: `${params.title} — K${Math.round(params.priceNgwee / 100).toLocaleString('en-US')}`,
        linkHref: params.linkHref,
      },
      client
    );
    await exec(`UPDATE saved_searches SET last_notified_at = NOW() WHERE id = $1`, [s.id]);
  }

  return matches.rows.length;
}
