import crypto from 'node:crypto';
import { Router } from 'express';
import { createCommissionRuleSchema, updateCommissionRuleSchema } from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { calculateCommission } from '../services/commissionService.js';

export const commissionRulesRouter = Router();

function requireConfigAdmin(roles: readonly string[]) {
  if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin')) {
    throw new AppError(403, 'FORBIDDEN', 'Configuration Administrator privileges are required.');
  }
}

interface RuleRow {
  id: string;
  code: string;
  name: string;
  scope: string;
  category_code: string | null;
  min_value_ngwee: string;
  max_value_ngwee: string | null;
  commission_bps: number;
  flat_fee_ngwee: string;
  priority: number;
  is_active: boolean;
  updated_at: Date;
}

function mapRule(r: RuleRow) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    scope: r.scope,
    categoryCode: r.category_code,
    minValueNgwee: Number(r.min_value_ngwee),
    maxValueNgwee: r.max_value_ngwee !== null ? Number(r.max_value_ngwee) : null,
    commissionBps: r.commission_bps,
    flatFeeNgwee: Number(r.flat_fee_ngwee),
    priority: r.priority,
    isActive: r.is_active,
    updatedAt: r.updated_at,
  };
}

/**
 * GET /api/v1/commission-rules/preview?scope=services&categoryCode=carpentry&amountNgwee=350000
 * Public calculator for transparent commission previews.
 */
commissionRulesRouter.get('/preview', async (req, res, next) => {
  try {
    const scopeRaw = typeof req.query.scope === 'string' ? req.query.scope : 'marketplace';
    const scope = (['marketplace', 'real_estate', 'services'].includes(scopeRaw)
      ? scopeRaw
      : 'marketplace') as 'marketplace' | 'real_estate' | 'services';
    const categoryCode = typeof req.query.categoryCode === 'string' ? req.query.categoryCode : null;
    const amountNgwee = Number(req.query.amountNgwee ?? 0);

    if (!Number.isFinite(amountNgwee) || amountNgwee <= 0) {
      throw new AppError(400, 'INVALID_AMOUNT', 'Provide a positive amountNgwee value.');
    }

    const calc = await calculateCommission({
      scope,
      categoryCode,
      amountNgwee: Math.round(amountNgwee),
    });

    res.json({
      success: true,
      message: 'Commission preview calculated.',
      correlationId: req.correlationId,
      data: calc,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/commission-rules
 * Lists all configured commission rules.
 */
commissionRulesRouter.get('/', async (req, res, next) => {
  try {
    const rows = await query<RuleRow>(
      `SELECT id, code, name, scope, category_code, min_value_ngwee::text, max_value_ngwee::text,
              commission_bps, flat_fee_ngwee::text, priority, is_active, updated_at
       FROM commission_rules
       ORDER BY scope ASC, priority ASC, min_value_ngwee ASC`
    );

    res.json({
      success: true,
      message: 'Commission rules retrieved.',
      correlationId: req.correlationId,
      data: {
        rules: rows.rows.map(mapRule),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/commission-rules
 * Creates a new category / value-tier commission rule (Admin only, audited).
 */
commissionRulesRouter.post('/', authenticateRequired, async (req, res, next) => {
  try {
    requireConfigAdmin(req.authUser!.roles);
    const input = createCommissionRuleSchema.parse(req.body);
    if (input.maxValueNgwee !== null && input.maxValueNgwee !== undefined && input.maxValueNgwee < input.minValueNgwee) {
      throw new AppError(400, 'INVALID_VALUE_BAND', 'Maximum value must be greater than or equal to minimum value.');
    }

    const code = `rule_${input.scope}_${crypto.randomBytes(4).toString('hex')}`;
    const actor = req.authUser!;

    const created = await withTransaction(async (client) => {
      const ins = await client.query<RuleRow>(
        `INSERT INTO commission_rules (
           code, name, scope, category_code, min_value_ngwee, max_value_ngwee,
           commission_bps, flat_fee_ngwee, priority, is_active, updated_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::uuid)
         RETURNING id, code, name, scope, category_code, min_value_ngwee::text, max_value_ngwee::text,
                   commission_bps, flat_fee_ngwee::text, priority, is_active, updated_at`,
        [
          code,
          input.name,
          input.scope,
          input.categoryCode ? input.categoryCode.trim() : null,
          input.minValueNgwee,
          input.maxValueNgwee ?? null,
          input.commissionBps,
          input.flatFeeNgwee,
          input.priority,
          input.isActive,
          actor.id,
        ]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'commission_rule_created', 'commission_rules', $3, $4, $5::jsonb)`,
        [actor.id, actor.roles[0] ?? 'config_admin', ins.rows[0]!.id, req.correlationId, JSON.stringify(input)]
      );

      return ins.rows[0]!;
    });

    res.status(201).json({
      success: true,
      message: 'Commission rule created.',
      correlationId: req.correlationId,
      data: mapRule(created),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/commission-rules/:id
 * Updates a commission rule (Admin only, audited).
 */
commissionRulesRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    requireConfigAdmin(req.authUser!.roles);
    const input = updateCommissionRuleSchema.parse(req.body);
    const actor = req.authUser!;

    const updated = await withTransaction(async (client) => {
      const upd = await client.query<RuleRow>(
        `UPDATE commission_rules
         SET name = COALESCE($1, name),
             scope = COALESCE($2, scope),
             category_code = CASE WHEN $3::boolean THEN $4 ELSE category_code END,
             min_value_ngwee = COALESCE($5, min_value_ngwee),
             max_value_ngwee = CASE WHEN $6::boolean THEN $7 ELSE max_value_ngwee END,
             commission_bps = COALESCE($8, commission_bps),
             flat_fee_ngwee = COALESCE($9, flat_fee_ngwee),
             priority = COALESCE($10, priority),
             is_active = COALESCE($11, is_active),
             updated_by = $12::uuid,
             updated_at = NOW()
         WHERE id = $13::uuid
         RETURNING id, code, name, scope, category_code, min_value_ngwee::text, max_value_ngwee::text,
                   commission_bps, flat_fee_ngwee::text, priority, is_active, updated_at`,
        [
          input.name ?? null,
          input.scope ?? null,
          input.categoryCode !== undefined,
          input.categoryCode ? input.categoryCode.trim() : null,
          input.minValueNgwee ?? null,
          input.maxValueNgwee !== undefined,
          input.maxValueNgwee ?? null,
          input.commissionBps ?? null,
          input.flatFeeNgwee ?? null,
          input.priority ?? null,
          input.isActive ?? null,
          actor.id,
          req.params.id,
        ]
      );

      if (!upd.rows[0]) {
        throw new AppError(404, 'RULE_NOT_FOUND', 'Commission rule not found.');
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'commission_rule_updated', 'commission_rules', $3, $4, $5::jsonb)`,
        [actor.id, actor.roles[0] ?? 'config_admin', upd.rows[0].id, req.correlationId, JSON.stringify(input)]
      );

      return upd.rows[0];
    });

    res.json({
      success: true,
      message: 'Commission rule updated.',
      correlationId: req.correlationId,
      data: mapRule(updated),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/v1/commission-rules/:id
 * Soft-disables a commission rule (no hard wipe — data safety).
 */
commissionRulesRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    requireConfigAdmin(req.authUser!.roles);
    const actor = req.authUser!;

    const upd = await query<{ id: string }>(
      `UPDATE commission_rules SET is_active = FALSE, updated_by = $1::uuid, updated_at = NOW()
       WHERE id = $2::uuid RETURNING id`,
      [actor.id, req.params.id]
    );
    if (!upd.rows[0]) throw new AppError(404, 'RULE_NOT_FOUND', 'Commission rule not found.');

    await query(
      `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
       VALUES ($1, $2, 'commission_rule_deactivated', 'commission_rules', $3, $4, '{}'::jsonb)`,
      [actor.id, actor.roles[0] ?? 'config_admin', upd.rows[0].id, req.correlationId]
    );

    res.json({
      success: true,
      message: 'Commission rule deactivated.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, isActive: false },
    });
  } catch (err) {
    next(err);
  }
});
