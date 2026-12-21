import crypto from 'node:crypto';
import { Router } from 'express';
import {
  createServiceBookingSchema,
  createServiceSchema,
  respondServiceBookingSchema,
  updateServiceSchema,
} from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired, requireVerifiedTrader } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationsService.js';
import { calculateCommission } from '../services/commissionService.js';
import { notifyMatchingSavedSearches } from '../services/savedSearchNotifier.js';

export const servicesRouter = Router();

/**
 * GET /api/v1/services
 * Public search & filter for Local Services & Trades (Maids, Carpentry, Welding, Plumbing, Solar, etc.).
 */
servicesRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const serviceCategory = typeof req.query.serviceCategory === 'string' ? req.query.serviceCategory : '';
    const district = typeof req.query.district === 'string' ? req.query.district.toUpperCase() : '';
    const pricingModel = typeof req.query.pricingModel === 'string' ? req.query.pricingModel : '';
    const maxRateNgwee = req.query.maxRateNgwee ? Number(req.query.maxRateNgwee) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    const conditions: string[] = [`s.status = 'active'`];
    const values: unknown[] = [];

    if (q) {
      values.push(`%${q}%`);
      const idx = values.length;
      conditions.push(`(s.title ILIKE $${idx} OR s.description ILIKE $${idx} OR s.suburb_area ILIKE $${idx})`);
    }
    if (serviceCategory) {
      values.push(serviceCategory);
      conditions.push(`s.service_category = $${values.length}`);
    }
    if (district) {
      values.push(district);
      conditions.push(`d.code = $${values.length}`);
    }
    if (pricingModel) {
      values.push(pricingModel);
      conditions.push(`s.pricing_model = $${values.length}`);
    }
    if (maxRateNgwee !== undefined && !Number.isNaN(maxRateNgwee) && maxRateNgwee > 0) {
      values.push(maxRateNgwee);
      conditions.push(`s.rate_ngwee <= $${values.length}`);
    }

    const orderBy =
      sort === 'rate_asc'
        ? 's.rate_ngwee ASC, s.created_at DESC'
        : sort === 'rate_desc'
          ? 's.rate_ngwee DESC, s.created_at DESC'
          : 's.created_at DESC';

    const rows = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      service_category: string;
      pricing_model: string;
      rate_ngwee: string;
      suburb_area: string;
      experience_years: number;
      availability_note: string;
      background_checked: boolean;
      tools_included: boolean;
      status: string;
      image_urls: string[];
      created_at: Date;
      district_code: string;
      district_name: string;
      provider_id: string;
      provider_name: string;
      provider_verified: boolean;
    }>(
      `SELECT s.id, s.slug, s.title, s.description, s.service_category, s.pricing_model,
              s.rate_ngwee::text, s.suburb_area, s.experience_years, s.availability_note,
              s.background_checked, s.tools_included, s.status, s.image_urls, s.created_at,
              d.code AS district_code, d.name AS district_name,
              u.id AS provider_id,
              COALESCE(up.display_name, 'Verified Service Provider') AS provider_name,
              (u.verification_status = 'verified_active') AS provider_verified
       FROM service_listings s
       INNER JOIN districts d ON d.id = s.district_id
       INNER JOIN users u ON u.id = s.provider_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 60`,
      values
    );

    res.json({
      success: true,
      message: 'Services retrieved.',
      correlationId: req.correlationId,
      data: {
        total: rows.rows.length,
        services: rows.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          description: r.description,
          serviceCategory: r.service_category,
          pricingModel: r.pricing_model,
          rateNgwee: Number(r.rate_ngwee),
          suburbArea: r.suburb_area,
          experienceYears: r.experience_years,
          availabilityNote: r.availability_note,
          backgroundChecked: r.background_checked,
          toolsIncluded: r.tools_included,
          status: r.status,
          imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
          districtCode: r.district_code,
          districtName: r.district_name,
          provider: {
            id: r.provider_id,
            displayName: r.provider_name,
            verified: r.provider_verified,
          },
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/services/mine
 * Provider's own services + incoming job bookings.
 */
servicesRouter.get('/mine', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const svcRes = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      service_category: string;
      pricing_model: string;
      rate_ngwee: string;
      suburb_area: string;
      experience_years: number;
      availability_note: string;
      background_checked: boolean;
      tools_included: boolean;
      status: string;
      image_urls: string[];
      district_code: string;
      district_name: string;
    }>(
      `SELECT s.id, s.slug, s.title, s.description, s.service_category, s.pricing_model,
              s.rate_ngwee::text, s.suburb_area, s.experience_years, s.availability_note,
              s.background_checked, s.tools_included, s.status, s.image_urls,
              d.code AS district_code, d.name AS district_name
       FROM service_listings s
       INNER JOIN districts d ON d.id = s.district_id
       WHERE s.status <> 'archived' AND ($1::boolean = TRUE OR s.provider_id = $2)
       ORDER BY s.updated_at DESC
       LIMIT 60`,
      [isAdmin, actor.id]
    );

    const bookRes = await query<{
      id: string;
      service_id: string;
      service_title: string;
      service_slug: string;
      preferred_date: Date | null;
      location_area: string;
      proposed_budget_ngwee: string;
      commission_bps_applied: number;
      commission_ngwee: string;
      commission_rule_name: string | null;
      job_details: string;
      status: string;
      provider_response: string | null;
      customer_name: string;
      created_at: Date;
    }>(
      `SELECT b.id, b.service_id, s.title AS service_title, s.slug AS service_slug,
              b.preferred_date, b.location_area, b.proposed_budget_ngwee::text,
              b.commission_bps_applied, b.commission_ngwee::text, b.commission_rule_name,
              b.job_details, b.status, b.provider_response,
              COALESCE(cp.display_name, 'Verified Customer') AS customer_name,
              b.created_at
       FROM service_bookings b
       INNER JOIN service_listings s ON s.id = b.service_id
       LEFT JOIN user_profiles cp ON cp.user_id = b.customer_id
       WHERE ($1::boolean = TRUE OR b.provider_id = $2)
       ORDER BY b.created_at DESC
       LIMIT 60`,
      [isAdmin, actor.id]
    );

    res.json({
      success: true,
      message: 'Provider services and bookings retrieved.',
      correlationId: req.correlationId,
      data: {
        services: svcRes.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          description: r.description,
          serviceCategory: r.service_category,
          pricingModel: r.pricing_model,
          rateNgwee: Number(r.rate_ngwee),
          suburbArea: r.suburb_area,
          experienceYears: r.experience_years,
          availabilityNote: r.availability_note,
          backgroundChecked: r.background_checked,
          toolsIncluded: r.tools_included,
          status: r.status,
          imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
          districtCode: r.district_code,
          districtName: r.district_name,
        })),
        bookings: bookRes.rows.map((b) => ({
          id: b.id,
          serviceId: b.service_id,
          serviceTitle: b.service_title,
          serviceSlug: b.service_slug,
          preferredDate: b.preferred_date,
          locationArea: b.location_area,
          proposedBudgetNgwee: Number(b.proposed_budget_ngwee),
          commissionBpsApplied: b.commission_bps_applied,
          commissionNgwee: Number(b.commission_ngwee),
          commissionRuleName: b.commission_rule_name,
          jobDetails: b.job_details,
          status: b.status,
          providerResponse: b.provider_response,
          customerName: b.customer_name,
          createdAt: b.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.get('/:idOrSlug', async (req, res, next) => {
  try {
    const key = String(req.params.idOrSlug ?? '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);

    const rows = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      service_category: string;
      pricing_model: string;
      rate_ngwee: string;
      suburb_area: string;
      experience_years: number;
      availability_note: string;
      background_checked: boolean;
      tools_included: boolean;
      status: string;
      image_urls: string[];
      created_at: Date;
      district_code: string;
      district_name: string;
      provider_id: string;
      provider_name: string;
      provider_verified: boolean;
    }>(
      `SELECT s.id, s.slug, s.title, s.description, s.service_category, s.pricing_model,
              s.rate_ngwee::text, s.suburb_area, s.experience_years, s.availability_note,
              s.background_checked, s.tools_included, s.status, s.image_urls, s.created_at,
              d.code AS district_code, d.name AS district_name,
              u.id AS provider_id,
              COALESCE(up.display_name, 'Verified Service Provider') AS provider_name,
              (u.verification_status = 'verified_active') AS provider_verified
       FROM service_listings s
       INNER JOIN districts d ON d.id = s.district_id
       INNER JOIN users u ON u.id = s.provider_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE s.status <> 'archived' AND ${isUuid ? 's.id = $1::uuid' : 's.slug = $1'}`,
      [key]
    );

    const r = rows.rows[0];
    if (!r) throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service listing not found.');

    const commissionPreview = await calculateCommission({
      scope: 'services',
      categoryCode: r.service_category,
      amountNgwee: Number(r.rate_ngwee),
    });

    res.json({
      success: true,
      message: 'Service details retrieved.',
      correlationId: req.correlationId,
      data: {
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description,
        serviceCategory: r.service_category,
        pricingModel: r.pricing_model,
        rateNgwee: Number(r.rate_ngwee),
        suburbArea: r.suburb_area,
        experienceYears: r.experience_years,
        availabilityNote: r.availability_note,
        backgroundChecked: r.background_checked,
        toolsIncluded: r.tools_included,
        status: r.status,
        imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
        districtCode: r.district_code,
        districtName: r.district_name,
        provider: {
          id: r.provider_id,
          displayName: r.provider_name,
          verified: r.provider_verified,
        },
        commissionPreview,
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.post('/', authenticateRequired, requireVerifiedTrader('sell'), async (req, res, next) => {
  try {
    const input = createServiceSchema.parse(req.body);
    const providerId = req.authUser!.id;

    const distRes = await query<{ id: string }>(
      `SELECT id FROM districts WHERE code = $1 AND is_active = TRUE`,
      [input.districtCode.toUpperCase()]
    );
    if (!distRes.rows[0]) throw new AppError(400, 'INVALID_DISTRICT', 'Selected district is not active.');

    const slugBase = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    const slug = `${slugBase}-${crypto.randomBytes(4).toString('hex')}`;

    const ins = await query<{ id: string; slug: string }>(
      `INSERT INTO service_listings (
         provider_id, district_id, slug, title, description, service_category,
         pricing_model, rate_ngwee, suburb_area, experience_years, availability_note,
         background_checked, tools_included, status, image_urls
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14::jsonb)
       RETURNING id, slug`,
      [
        providerId,
        distRes.rows[0].id,
        slug,
        input.title,
        input.description,
        input.serviceCategory,
        input.pricingModel,
        input.rateNgwee,
        input.suburbArea,
        input.experienceYears,
        input.availabilityNote,
        input.backgroundChecked,
        input.toolsIncluded,
        JSON.stringify(input.imageUrls),
      ]
    );

    void notifyMatchingSavedSearches({
      scope: 'services',
      ownerUserId: providerId,
      title: input.title,
      description: input.description,
      categoryCode: input.serviceCategory,
      districtCode: input.districtCode,
      priceNgwee: input.rateNgwee,
      linkHref: `/services/${ins.rows[0]!.slug}`,
    }).catch(() => undefined);

    res.status(201).json({
      success: true,
      message: 'Service published to Services & Trades directory.',
      correlationId: req.correlationId,
      data: ins.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const input = updateServiceSchema.parse(req.body);
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const existing = await query<{ id: string; provider_id: string }>(
      `SELECT id, provider_id FROM service_listings WHERE id = $1::uuid`,
      [req.params.id]
    );
    if (!existing.rows[0]) throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service listing not found.');
    if (!isAdmin && existing.rows[0].provider_id !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the service provider can edit this listing.');
    }

    let districtId: string | null = null;
    if (input.districtCode) {
      const d = await query<{ id: string }>(`SELECT id FROM districts WHERE code = $1`, [
        input.districtCode.toUpperCase(),
      ]);
      districtId = d.rows[0]?.id ?? null;
    }

    const upd = await query<{ id: string; slug: string; status: string }>(
      `UPDATE service_listings
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           district_id = COALESCE($3, district_id),
           suburb_area = COALESCE($4, suburb_area),
           service_category = COALESCE($5, service_category),
           pricing_model = COALESCE($6, pricing_model),
           rate_ngwee = COALESCE($7, rate_ngwee),
           experience_years = COALESCE($8, experience_years),
           availability_note = COALESCE($9, availability_note),
           background_checked = COALESCE($10, background_checked),
           tools_included = COALESCE($11, tools_included),
           status = COALESCE($12, status),
           image_urls = COALESCE($13::jsonb, image_urls),
           updated_at = NOW()
       WHERE id = $14::uuid
       RETURNING id, slug, status`,
      [
        input.title ?? null,
        input.description ?? null,
        districtId,
        input.suburbArea ?? null,
        input.serviceCategory ?? null,
        input.pricingModel ?? null,
        input.rateNgwee ?? null,
        input.experienceYears ?? null,
        input.availabilityNote ?? null,
        input.backgroundChecked ?? null,
        input.toolsIncluded ?? null,
        input.status ?? null,
        input.imageUrls ? JSON.stringify(input.imageUrls) : null,
        req.params.id,
      ]
    );

    res.json({
      success: true,
      message: 'Service updated.',
      correlationId: req.correlationId,
      data: upd.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const upd = await query<{ id: string }>(
      `UPDATE service_listings SET status = 'archived', updated_at = NOW()
       WHERE id = $1::uuid AND ($2::boolean = TRUE OR provider_id = $3)
       RETURNING id`,
      [req.params.id, isAdmin, actor.id]
    );
    if (!upd.rows[0]) throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service listing not found.');

    res.json({
      success: true,
      message: 'Service archived.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: 'archived' },
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.post('/:id/bookings', authenticateRequired, requireVerifiedTrader('buy'), async (req, res, next) => {
  try {
    const input = createServiceBookingSchema.parse(req.body);
    const customerId = req.authUser!.id;

    const sRes = await query<{
      id: string;
      provider_id: string;
      title: string;
      service_category: string;
      status: string;
    }>(`SELECT id, provider_id, title, service_category, status FROM service_listings WHERE id = $1::uuid`, [
      req.params.id,
    ]);
    const svc = sRes.rows[0];
    if (!svc || svc.status !== 'active') {
      throw new AppError(404, 'SERVICE_UNAVAILABLE', 'This service is currently unavailable.');
    }
    if (svc.provider_id === customerId) {
      throw new AppError(403, 'SELF_BOOKING_PROHIBITED', 'You cannot book your own service.');
    }

    const created = await withTransaction(async (client) => {
      const comm = await calculateCommission(
        {
          scope: 'services',
          categoryCode: svc.service_category,
          amountNgwee: input.proposedBudgetNgwee,
        },
        client
      );

      const ins = await client.query<{ id: string }>(
        `INSERT INTO service_bookings (
           service_id, customer_id, provider_id, preferred_date, location_area,
           proposed_budget_ngwee, commission_bps_applied, commission_ngwee, commission_rule_name, job_details
         ) VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          svc.id,
          customerId,
          svc.provider_id,
          input.preferredDate ?? null,
          input.locationArea,
          input.proposedBudgetNgwee,
          comm.commissionBps,
          comm.totalCommissionNgwee,
          comm.ruleName,
          input.jobDetails,
        ]
      );

      await createNotification(
        {
          userId: svc.provider_id,
          category: 'order',
          title: `New Service Booking: ${svc.title}`,
          body: `${input.locationArea} — ${input.jobDetails.slice(0, 100)}`,
          linkHref: '/services',
        },
        client
      );

      return { bookingId: ins.rows[0]!.id, commission: comm };
    });

    res.status(201).json({
      success: true,
      message: 'Service booking sent to verified provider.',
      correlationId: req.correlationId,
      data: created,
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.post('/bookings/:bookingId/respond', authenticateRequired, async (req, res, next) => {
  try {
    const input = respondServiceBookingSchema.parse(req.body);
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const result = await withTransaction(async (client) => {
      const bRes = await client.query<{ id: string; customer_id: string; provider_id: string }>(
        `SELECT id, customer_id, provider_id FROM service_bookings WHERE id = $1::uuid`,
        [req.params.bookingId]
      );
      const b = bRes.rows[0];
      if (!b) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
      if (!isAdmin && b.provider_id !== actor.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only the service provider can respond to this booking.');
      }

      await client.query(
        `UPDATE service_bookings SET status = $1, provider_response = $2, updated_at = NOW() WHERE id = $3`,
        [input.decision, input.providerResponse, b.id]
      );

      await createNotification(
        {
          userId: b.customer_id,
          category: 'order',
          title: `Service Booking ${input.decision === 'accepted' ? 'Confirmed' : 'Updated'}`,
          body: input.providerResponse,
          linkHref: '/services',
        },
        client
      );

      return { id: b.id, status: input.decision };
    });

    res.json({
      success: true,
      message: `Booking marked as ${result.status}.`,
      correlationId: req.correlationId,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});
