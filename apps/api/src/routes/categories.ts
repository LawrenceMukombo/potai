import { Router } from 'express';
import { createCategorySchema, updateCategorySchema } from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (req, res, next) => {
  try {
    const result = await query<{
      id: string;
      slug: string;
      name: string;
      description: string | null;
      is_regulated: boolean;
      checkout_enabled: boolean;
      requires_inspection_eligible: boolean;
      sort_order: number;
      active_listing_count: string;
    }>(
      `SELECT c.id, c.slug, c.name, c.description, c.is_regulated, c.checkout_enabled,
              c.requires_inspection_eligible, c.sort_order,
              COUNT(l.id) FILTER (WHERE l.status = 'active') AS active_listing_count
       FROM categories c
       LEFT JOIN listings l ON l.category_id = c.id
       WHERE c.is_active = TRUE
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );

    res.json({
      success: true,
      message: 'Categories retrieved.',
      correlationId: req.correlationId,
      data: {
        categories: result.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          description: r.description,
          isRegulated: r.is_regulated,
          checkoutEnabled: r.checkout_enabled,
          requiresInspectionEligible: r.requires_inspection_eligible,
          activeListingCount: Number(r.active_listing_count),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

categoriesRouter.post('/', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const input = createCategorySchema.parse(req.body);
    const created = await query<{ id: string; slug: string; name: string }>(
      `INSERT INTO categories (slug, name, description, is_regulated, checkout_enabled, requires_inspection_eligible, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING id, slug, name`,
      [
        input.slug,
        input.name,
        input.description ?? null,
        input.isRegulated,
        input.checkoutEnabled,
        input.requiresInspectionEligible,
        input.sortOrder,
      ]
    );
    res.status(201).json({
      success: true,
      message: 'Category created.',
      correlationId: req.correlationId,
      data: created.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

categoriesRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const input = updateCategorySchema.parse(req.body);
    const updated = await query<{ id: string; slug: string; name: string; is_active: boolean }>(
      `UPDATE categories
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           is_regulated = COALESCE($3, is_regulated),
           checkout_enabled = COALESCE($4, checkout_enabled),
           requires_inspection_eligible = COALESCE($5, requires_inspection_eligible),
           sort_order = COALESCE($6, sort_order),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8::uuid
       RETURNING id, slug, name, is_active`,
      [
        input.name ?? null,
        input.description ?? null,
        input.isRegulated ?? null,
        input.checkoutEnabled ?? null,
        input.requiresInspectionEligible ?? null,
        input.sortOrder ?? null,
        input.isActive ?? null,
        req.params.id,
      ]
    );
    if (!updated.rows[0]) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found.');
    }
    res.json({
      success: true,
      message: 'Category updated.',
      correlationId: req.correlationId,
      data: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

categoriesRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    if (!hasPermission(req.authUser!.roles, 'config:manage')) {
      throw new AppError(403, 'FORBIDDEN', 'Configuration administrator privileges required.');
    }
    const disabled = await query<{ id: string }>(
      `UPDATE categories SET is_active = FALSE, updated_at = NOW() WHERE id = $1::uuid RETURNING id`,
      [req.params.id]
    );
    if (!disabled.rows[0]) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found.');
    }
    res.json({
      success: true,
      message: 'Category archived.',
      correlationId: req.correlationId,
      data: { id: disabled.rows[0].id, isActive: false },
    });
  } catch (err) {
    next(err);
  }
});
