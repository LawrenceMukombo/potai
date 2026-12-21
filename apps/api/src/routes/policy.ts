import { Router } from 'express';
import { feePreviewQuerySchema } from '@zambid/shared';
import { calculateOrderFeeAllocation } from '@zambid/policy';
import { query } from '../db.js';

export const policyRouter = Router();

policyRouter.get('/fees/preview', (req, res, next) => {
  try {
    const parsed = feePreviewQuerySchema.parse(req.query);
    const allocation = calculateOrderFeeAllocation(parsed.itemPriceNgwee, parsed.deliveryFeeNgwee);
    res.json({
      success: true,
      message: 'Proposed fee allocation calculated in integer ngwee.',
      correlationId: req.correlationId,
      data: allocation,
    });
  } catch (err) {
    next(err);
  }
});

policyRouter.get('/flags', async (req, res, next) => {
  try {
    const result = await query<{
      flag_key: string;
      enabled: boolean;
      requires_external_approval: boolean;
      description: string;
    }>(`SELECT flag_key, enabled, requires_external_approval, description FROM feature_flags ORDER BY flag_key ASC`);

    res.json({
      success: true,
      message: 'Public feature gate posture retrieved.',
      correlationId: req.correlationId,
      data: {
        flags: result.rows.map((r) => ({
          key: r.flag_key,
          enabled: r.enabled,
          requiresExternalApproval: r.requires_external_approval,
          description: r.description,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});
