import type pg from 'pg';
import { query } from '../db.js';

export interface CommissionCalculation {
  ruleId: string | null;
  ruleName: string;
  scope: string;
  categoryCode: string | null;
  commissionBps: number;
  flatFeeNgwee: number;
  percentageFeeNgwee: number;
  totalCommissionNgwee: number;
  netToProviderNgwee: number;
}

/**
 * Evaluates active commission_rules by scope, category_code, and transaction value band (ngwee).
 * Priority order:
 *  1. Exact scope match over 'all'
 *  2. Exact category_code match over NULL (wildcard)
 *  3. Lowest priority number
 * Falls back to site_settings.default_commission_bps if no rule matches.
 */
export async function calculateCommission(
  params: {
    scope: 'marketplace' | 'real_estate' | 'services';
    categoryCode?: string | null;
    amountNgwee: number;
  },
  client?: pg.PoolClient
): Promise<CommissionCalculation> {
  const exec = client ? client.query.bind(client) : query;
  const cat = params.categoryCode?.trim() || null;

  const ruleRes = await exec<{
    id: string;
    name: string;
    scope: string;
    category_code: string | null;
    commission_bps: number;
    flat_fee_ngwee: string;
  }>(
    `SELECT id, name, scope, category_code, commission_bps, flat_fee_ngwee::text
     FROM commission_rules
     WHERE is_active = TRUE
       AND (scope = $1 OR scope = 'all')
       AND ($2::text IS NULL AND category_code IS NULL OR category_code = $2::text OR category_code IS NULL)
       AND min_value_ngwee <= $3::bigint
       AND (max_value_ngwee IS NULL OR max_value_ngwee >= $3::bigint)
     ORDER BY
       CASE WHEN scope = $1 THEN 0 ELSE 1 END ASC,
       CASE WHEN $2::text IS NOT NULL AND category_code = $2::text THEN 0 ELSE 1 END ASC,
       priority ASC,
       min_value_ngwee DESC
     LIMIT 1`,
    [params.scope, cat, params.amountNgwee]
  );

  const matched = ruleRes.rows[0];
  if (matched) {
    const flatFeeNgwee = Number(matched.flat_fee_ngwee);
    const percentageFeeNgwee = Math.round((params.amountNgwee * matched.commission_bps) / 10_000);
    const totalCommissionNgwee = Math.min(params.amountNgwee, percentageFeeNgwee + flatFeeNgwee);
    return {
      ruleId: matched.id,
      ruleName: matched.name,
      scope: matched.scope,
      categoryCode: matched.category_code,
      commissionBps: matched.commission_bps,
      flatFeeNgwee,
      percentageFeeNgwee,
      totalCommissionNgwee,
      netToProviderNgwee: Math.max(0, params.amountNgwee - totalCommissionNgwee),
    };
  }

  // Fallback to site_settings.default_commission_bps
  const fallbackRes = await exec<{ default_commission_bps: number }>(
    `SELECT default_commission_bps FROM site_settings WHERE id = 'default'`
  );
  const defaultBps = fallbackRes.rows[0]?.default_commission_bps ?? 400;
  const percentageFeeNgwee = Math.round((params.amountNgwee * defaultBps) / 10_000);

  return {
    ruleId: null,
    ruleName: 'Platform Default Commission',
    scope: params.scope,
    categoryCode: null,
    commissionBps: defaultBps,
    flatFeeNgwee: 0,
    percentageFeeNgwee,
    totalCommissionNgwee: percentageFeeNgwee,
    netToProviderNgwee: Math.max(0, params.amountNgwee - percentageFeeNgwee),
  };
}
