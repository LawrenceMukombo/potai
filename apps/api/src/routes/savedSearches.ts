import { Router } from 'express';
import { createSavedSearchSchema, updateSavedSearchSchema } from '@zambid/shared';
import { query } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const savedSearchesRouter = Router();

savedSearchesRouter.get('/', authenticateRequired, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await query<{
      id: string;
      name: string;
      scope: string;
      query_text: string | null;
      category_code: string | null;
      district_code: string | null;
      min_price_ngwee: string | null;
      max_price_ngwee: string | null;
      notify_enabled: boolean;
      last_notified_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, name, scope, query_text, category_code, district_code,
              min_price_ngwee::text, max_price_ngwee::text, notify_enabled, last_notified_at, created_at
       FROM saved_searches
       WHERE user_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 40`,
      [userId]
    );

    res.json({
      success: true,
      message: 'Saved searches retrieved.',
      correlationId: req.correlationId,
      data: {
        savedSearches: rows.rows.map((r) => ({
          id: r.id,
          name: r.name,
          scope: r.scope,
          queryText: r.query_text ?? '',
          categoryCode: r.category_code ?? '',
          districtCode: r.district_code ?? '',
          minPriceNgwee: r.min_price_ngwee ? Number(r.min_price_ngwee) : null,
          maxPriceNgwee: r.max_price_ngwee ? Number(r.max_price_ngwee) : null,
          notifyEnabled: r.notify_enabled,
          lastNotifiedAt: r.last_notified_at,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

savedSearchesRouter.post('/', authenticateRequired, async (req, res, next) => {
  try {
    const input = createSavedSearchSchema.parse(req.body);
    const userId = req.authUser!.id;

    const ins = await query<{ id: string }>(
      `INSERT INTO saved_searches (
         user_id, name, scope, query_text, category_code, district_code,
         min_price_ngwee, max_price_ngwee, notify_enabled
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        userId,
        input.name,
        input.scope,
        input.queryText || null,
        input.categoryCode || null,
        input.districtCode ? input.districtCode.toUpperCase() : null,
        input.minPriceNgwee ?? null,
        input.maxPriceNgwee ?? null,
        input.notifyEnabled,
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Search saved! You will be notified when similar listings become available.',
      correlationId: req.correlationId,
      data: { id: ins.rows[0]!.id },
    });
  } catch (err) {
    next(err);
  }
});

savedSearchesRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const input = updateSavedSearchSchema.parse(req.body);
    const upd = await query<{ id: string; notify_enabled: boolean }>(
      `UPDATE saved_searches
       SET name = COALESCE($1, name),
           notify_enabled = COALESCE($2, notify_enabled),
           updated_at = NOW()
       WHERE id = $3::uuid AND user_id = $4::uuid
       RETURNING id, notify_enabled`,
      [input.name ?? null, input.notifyEnabled ?? null, req.params.id, req.authUser!.id]
    );
    if (!upd.rows[0]) throw new AppError(404, 'SAVED_SEARCH_NOT_FOUND', 'Saved search not found.');

    res.json({
      success: true,
      message: 'Saved search updated.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, notifyEnabled: upd.rows[0].notify_enabled },
    });
  } catch (err) {
    next(err);
  }
});

savedSearchesRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const del = await query<{ id: string }>(
      `DELETE FROM saved_searches WHERE id = $1::uuid AND user_id = $2::uuid RETURNING id`,
      [req.params.id, req.authUser!.id]
    );
    if (!del.rows[0]) throw new AppError(404, 'SAVED_SEARCH_NOT_FOUND', 'Saved search not found.');

    res.json({
      success: true,
      message: 'Saved search removed.',
      correlationId: req.correlationId,
      data: { id: del.rows[0].id },
    });
  } catch (err) {
    next(err);
  }
});
