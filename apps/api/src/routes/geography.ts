import { Router } from 'express';
import { createPickupPointSchema, updatePickupPointSchema } from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const geographyRouter = Router();

geographyRouter.get('/districts', async (req, res, next) => {
  try {
    const activeOnly = req.query.activeOnly === 'true';
    const result = await query<{
      id: string;
      code: string;
      name: string;
      province_code: string;
      province_name: string;
      rollout_phase: number;
      is_active: boolean;
      lon: number | null;
      lat: number | null;
    }>(
      `SELECT d.id, d.code, d.name, p.code AS province_code, p.name AS province_name,
              d.rollout_phase, d.is_active,
              ST_X(d.centroid) AS lon, ST_Y(d.centroid) AS lat
       FROM districts d
       INNER JOIN provinces p ON p.id = d.province_id
       WHERE ($1::boolean = FALSE OR d.is_active = TRUE)
       ORDER BY d.rollout_phase ASC, d.name ASC`,
      [activeOnly]
    );

    res.json({
      success: true,
      message: 'Districts retrieved.',
      correlationId: req.correlationId,
      data: {
        districts: result.rows.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          provinceCode: r.province_code,
          provinceName: r.province_name,
          rolloutPhase: r.rollout_phase,
          isActive: r.is_active,
          centroid: r.lon !== null && r.lat !== null ? { lon: r.lon, lat: r.lat } : null,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

geographyRouter.get('/pickup-points', async (req, res, next) => {
  try {
    const districtCode = typeof req.query.district === 'string' ? req.query.district.toUpperCase() : null;
    const result = await query<{
      id: string;
      code: string;
      name: string;
      operator_note: string | null;
      address_summary: string;
      operating_hours: string | null;
      supports_inspection: boolean;
      is_active: boolean;
      is_proposed_pilot: boolean;
      district_code: string;
      district_name: string;
      lon: number | null;
      lat: number | null;
    }>(
      `SELECT pp.id, pp.code, pp.name, pp.operator_note, pp.address_summary, pp.operating_hours,
              pp.supports_inspection, pp.is_active, pp.is_proposed_pilot,
              d.code AS district_code, d.name AS district_name,
              ST_X(pp.location) AS lon, ST_Y(pp.location) AS lat
       FROM pickup_points pp
       INNER JOIN districts d ON d.id = pp.district_id
       WHERE pp.is_active = TRUE
         AND ($1::text IS NULL OR d.code = $1)
       ORDER BY pp.name ASC`,
      [districtCode]
    );

    res.json({
      success: true,
      message: 'Approved public pickup points retrieved.',
      correlationId: req.correlationId,
      data: {
        pickupPoints: result.rows.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          operatorNote: r.operator_note,
          addressSummary: r.address_summary,
          operatingHours: r.operating_hours,
          supportsInspection: r.supports_inspection,
          isProposedPilot: r.is_proposed_pilot,
          districtCode: r.district_code,
          districtName: r.district_name,
          location: r.lon !== null && r.lat !== null ? { lon: r.lon, lat: r.lat } : null,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

geographyRouter.post('/pickup-points', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const input = createPickupPointSchema.parse(req.body);
    const distRes = await query<{ id: string }>(
      `SELECT id FROM districts WHERE code = $1`,
      [input.districtCode.toUpperCase()]
    );
    if (!distRes.rows[0]) {
      throw new AppError(400, 'INVALID_DISTRICT', 'District not found.');
    }

    const created = await query<{ id: string; code: string; name: string }>(
      `INSERT INTO pickup_points (
         district_id, code, name, operator_note, address_summary, operating_hours,
         supports_inspection, is_active, is_proposed_pilot, location
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, TRUE, FALSE,
         CASE WHEN $8::double precision IS NOT NULL AND $9::double precision IS NOT NULL
              THEN ST_SetSRID(ST_MakePoint($8, $9), 4326) ELSE NULL END
       )
       RETURNING id, code, name`,
      [
        distRes.rows[0].id,
        input.code.toUpperCase(),
        input.name,
        input.operatorNote ?? null,
        input.addressSummary,
        input.operatingHours ?? null,
        input.supportsInspection,
        input.lon ?? null,
        input.lat ?? null,
      ]
    );
    res.status(201).json({
      success: true,
      message: 'Pickup point created.',
      correlationId: req.correlationId,
      data: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

geographyRouter.patch('/pickup-points/:id', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const input = updatePickupPointSchema.parse(req.body);
    const updated = await query<{ id: string; code: string; name: string; is_active: boolean }>(
      `UPDATE pickup_points
       SET name = COALESCE($1, name),
           operator_note = COALESCE($2, operator_note),
           address_summary = COALESCE($3, address_summary),
           operating_hours = COALESCE($4, operating_hours),
           supports_inspection = COALESCE($5, supports_inspection),
           is_active = COALESCE($6, is_active),
           updated_at = NOW()
       WHERE id = $7::uuid
       RETURNING id, code, name, is_active`,
      [
        input.name ?? null,
        input.operatorNote ?? null,
        input.addressSummary ?? null,
        input.operatingHours ?? null,
        input.supportsInspection ?? null,
        input.isActive ?? null,
        req.params.id,
      ]
    );
    if (!updated.rows[0]) {
      throw new AppError(404, 'PICKUP_POINT_NOT_FOUND', 'Pickup point not found.');
    }
    res.json({
      success: true,
      message: 'Pickup point updated.',
      correlationId: req.correlationId,
      data: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

geographyRouter.delete('/pickup-points/:id', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const disabled = await query<{ id: string }>(
      `UPDATE pickup_points SET is_active = FALSE, updated_at = NOW() WHERE id = $1::uuid RETURNING id`,
      [req.params.id]
    );
    if (!disabled.rows[0]) {
      throw new AppError(404, 'PICKUP_POINT_NOT_FOUND', 'Pickup point not found.');
    }
    res.json({
      success: true,
      message: 'Pickup point archived.',
      correlationId: req.correlationId,
      data: { id: disabled.rows[0].id, isActive: false },
    });
  } catch (err) {
    next(err);
  }
});
