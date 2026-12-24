import crypto from 'node:crypto';
import { Router } from 'express';
import {
  createPropertyInquirySchema,
  createPropertySchema,
  respondPropertyInquirySchema,
  updatePropertySchema,
} from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired, requireVerifiedTrader } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { createNotification } from '../services/notificationsService.js';
import { notifyMatchingSavedSearches } from '../services/savedSearchNotifier.js';

export const propertiesRouter = Router();

/**
 * GET /api/v1/properties
 * Public search & filtering for Real Estate & Land (For Sale, For Rent, Plots, Farms, Commercial).
 */
propertiesRouter.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const transactionType = typeof req.query.transactionType === 'string' ? req.query.transactionType : '';
    const propertyType = typeof req.query.propertyType === 'string' ? req.query.propertyType : '';
    const tenureType = typeof req.query.tenureType === 'string' ? req.query.tenureType : '';
    const district = typeof req.query.district === 'string' ? req.query.district.toUpperCase() : '';
    const minPriceNgwee = req.query.minPriceNgwee ? Number(req.query.minPriceNgwee) : undefined;
    const maxPriceNgwee = req.query.maxPriceNgwee ? Number(req.query.maxPriceNgwee) : undefined;
    const minBedrooms = req.query.minBedrooms ? Number(req.query.minBedrooms) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    const conditions: string[] = [`p.status IN ('active', 'under_offer')`];
    const values: unknown[] = [];

    if (q) {
      values.push(`%${q}%`);
      const idx = values.length;
      conditions.push(`(p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR p.suburb_area ILIKE $${idx})`);
    }
    if (transactionType) {
      values.push(transactionType);
      conditions.push(`p.transaction_type = $${values.length}`);
    }
    if (propertyType) {
      values.push(propertyType);
      conditions.push(`p.property_type = $${values.length}`);
    }
    if (tenureType) {
      values.push(tenureType);
      conditions.push(`p.tenure_type = $${values.length}`);
    }
    if (district) {
      values.push(district);
      conditions.push(`d.code = $${values.length}`);
    }
    if (minPriceNgwee !== undefined && !Number.isNaN(minPriceNgwee)) {
      values.push(minPriceNgwee);
      conditions.push(`p.price_ngwee >= $${values.length}`);
    }
    if (maxPriceNgwee !== undefined && !Number.isNaN(maxPriceNgwee) && maxPriceNgwee > 0) {
      values.push(maxPriceNgwee);
      conditions.push(`p.price_ngwee <= $${values.length}`);
    }
    if (minBedrooms !== undefined && !Number.isNaN(minBedrooms) && minBedrooms > 0) {
      values.push(minBedrooms);
      conditions.push(`p.bedrooms >= $${values.length}`);
    }

    const orderBy =
      sort === 'price_asc'
        ? 'p.price_ngwee ASC, p.created_at DESC'
        : sort === 'price_desc'
          ? 'p.price_ngwee DESC, p.created_at DESC'
          : 'p.created_at DESC';

    const rows = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      transaction_type: string;
      property_type: string;
      tenure_type: string;
      price_ngwee: string;
      price_period: string;
      deposit_ngwee: string | null;
      suburb_area: string;
      bedrooms: number | null;
      bathrooms: number | null;
      area_sqm: string | null;
      area_hectares: string | null;
      furnished: boolean;
      has_borehole: boolean;
      has_solar_backup: boolean;
      has_wall_fence: boolean;
      status: string;
      image_urls: string[];
      latitude: number | null;
      longitude: number | null;
      gps_verified: boolean;
      gps_source: string | null;
      created_at: Date;
      district_code: string;
      district_name: string;
      owner_id: string;
      owner_display_name: string;
      owner_verified: boolean;
    }>(
      `SELECT p.id, p.slug, p.title, p.description, p.transaction_type, p.property_type, p.tenure_type,
              p.price_ngwee::text, p.price_period, p.deposit_ngwee::text, p.suburb_area,
              p.bedrooms, p.bathrooms, p.area_sqm::text, p.area_hectares::text,
              p.furnished, p.has_borehole, p.has_solar_backup, p.has_wall_fence,
              p.status, p.image_urls, p.latitude, p.longitude, p.gps_verified, p.gps_source, p.created_at,
              d.code AS district_code, d.name AS district_name,
              u.id AS owner_id,
              COALESCE(up.display_name, 'Verified Property Owner') AS owner_display_name,
              (u.verification_status = 'verified_active') AS owner_verified
       FROM properties p
       INNER JOIN districts d ON d.id = p.district_id
       INNER JOIN users u ON u.id = p.owner_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 60`,
      values
    );

    res.json({
      success: true,
      message: 'Properties retrieved.',
      correlationId: req.correlationId,
      data: {
        total: rows.rows.length,
        properties: rows.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          summary: r.description.slice(0, 180),
          description: r.description,
          transactionType: r.transaction_type,
          propertyType: r.property_type,
          tenureType: r.tenure_type,
          priceNgwee: Number(r.price_ngwee),
          pricePeriod: r.price_period,
          depositNgwee: r.deposit_ngwee ? Number(r.deposit_ngwee) : null,
          suburbArea: r.suburb_area,
          bedrooms: r.bedrooms,
          bathrooms: r.bathrooms,
          areaSqm: r.area_sqm ? Number(r.area_sqm) : null,
          areaHectares: r.area_hectares ? Number(r.area_hectares) : null,
          furnished: r.furnished,
          hasBorehole: r.has_borehole,
          hasSolarBackup: r.has_solar_backup,
          hasWallFence: r.has_wall_fence,
          status: r.status,
          imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
          latitude: r.latitude,
          longitude: r.longitude,
          gpsVerified: Boolean(r.gps_verified),
          gpsSource: r.gps_source ?? 'suburb_researched',
          districtCode: r.district_code,
          districtName: r.district_name,
          owner: {
            id: r.owner_id,
            displayName: r.owner_display_name,
            verified: r.owner_verified,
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
 * GET /api/v1/properties/mine
 * Property owner's own advertisements + incoming viewing/buy/rent inquiries.
 */
propertiesRouter.get('/mine', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const propsRes = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      transaction_type: string;
      property_type: string;
      tenure_type: string;
      price_ngwee: string;
      price_period: string;
      deposit_ngwee: string | null;
      suburb_area: string;
      bedrooms: number | null;
      bathrooms: number | null;
      area_sqm: string | null;
      area_hectares: string | null;
      furnished: boolean;
      has_borehole: boolean;
      has_solar_backup: boolean;
      has_wall_fence: boolean;
      status: string;
      image_urls: string[];
      latitude: number | null;
      longitude: number | null;
      gps_verified: boolean;
      gps_source: string | null;
      district_code: string;
      district_name: string;
    }>(
      `SELECT p.id, p.slug, p.title, p.description, p.transaction_type, p.property_type, p.tenure_type,
              p.price_ngwee::text, p.price_period, p.deposit_ngwee::text, p.suburb_area,
              p.bedrooms, p.bathrooms, p.area_sqm::text, p.area_hectares::text,
              p.furnished, p.has_borehole, p.has_solar_backup, p.has_wall_fence,
              p.status, p.image_urls, p.latitude, p.longitude, p.gps_verified, p.gps_source,
              d.code AS district_code, d.name AS district_name
       FROM properties p
       INNER JOIN districts d ON d.id = p.district_id
       WHERE p.status <> 'archived' AND ($1::boolean = TRUE OR p.owner_id = $2)
       ORDER BY p.updated_at DESC
       LIMIT 60`,
      [isAdmin, actor.id]
    );

    const inqRes = await query<{
      id: string;
      property_id: string;
      property_title: string;
      property_slug: string;
      inquiry_type: string;
      proposed_amount_ngwee: string | null;
      preferred_date: Date | null;
      lease_months: number | null;
      message: string;
      status: string;
      owner_response: string | null;
      applicant_name: string;
      created_at: Date;
    }>(
      `SELECT i.id, i.property_id, p.title AS property_title, p.slug AS property_slug,
              i.inquiry_type, i.proposed_amount_ngwee::text, i.preferred_date, i.lease_months,
              i.message, i.status, i.owner_response,
              COALESCE(ap.display_name, 'Verified Applicant') AS applicant_name,
              i.created_at
       FROM property_inquiries i
       INNER JOIN properties p ON p.id = i.property_id
       LEFT JOIN user_profiles ap ON ap.user_id = i.applicant_id
       WHERE ($1::boolean = TRUE OR i.owner_id = $2)
       ORDER BY i.created_at DESC
       LIMIT 60`,
      [isAdmin, actor.id]
    );

    res.json({
      success: true,
      message: 'Owner properties and inquiries retrieved.',
      correlationId: req.correlationId,
      data: {
        properties: propsRes.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          description: r.description,
          transactionType: r.transaction_type,
          propertyType: r.property_type,
          tenureType: r.tenure_type,
          priceNgwee: Number(r.price_ngwee),
          pricePeriod: r.price_period,
          depositNgwee: r.deposit_ngwee ? Number(r.deposit_ngwee) : null,
          suburbArea: r.suburb_area,
          bedrooms: r.bedrooms,
          bathrooms: r.bathrooms,
          areaSqm: r.area_sqm ? Number(r.area_sqm) : null,
          areaHectares: r.area_hectares ? Number(r.area_hectares) : null,
          furnished: r.furnished,
          hasBorehole: r.has_borehole,
          hasSolarBackup: r.has_solar_backup,
          hasWallFence: r.has_wall_fence,
          status: r.status,
          imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
          latitude: r.latitude,
          longitude: r.longitude,
          gpsVerified: Boolean(r.gps_verified),
          gpsSource: r.gps_source ?? 'suburb_researched',
          districtCode: r.district_code,
          districtName: r.district_name,
        })),
        inquiries: inqRes.rows.map((i) => ({
          id: i.id,
          propertyId: i.property_id,
          propertyTitle: i.property_title,
          propertySlug: i.property_slug,
          inquiryType: i.inquiry_type,
          proposedAmountNgwee: i.proposed_amount_ngwee ? Number(i.proposed_amount_ngwee) : null,
          preferredDate: i.preferred_date,
          leaseMonths: i.lease_months,
          message: i.message,
          status: i.status,
          ownerResponse: i.owner_response,
          applicantName: i.applicant_name,
          createdAt: i.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.get('/:idOrSlug', async (req, res, next) => {
  try {
    const key = String(req.params.idOrSlug ?? '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);

    const rows = await query<{
      id: string;
      slug: string;
      title: string;
      description: string;
      transaction_type: string;
      property_type: string;
      tenure_type: string;
      price_ngwee: string;
      price_period: string;
      deposit_ngwee: string | null;
      suburb_area: string;
      bedrooms: number | null;
      bathrooms: number | null;
      area_sqm: string | null;
      area_hectares: string | null;
      furnished: boolean;
      has_borehole: boolean;
      has_solar_backup: boolean;
      has_wall_fence: boolean;
      status: string;
      image_urls: string[];
      latitude: number | null;
      longitude: number | null;
      gps_verified: boolean;
      gps_source: string | null;
      created_at: Date;
      district_code: string;
      district_name: string;
      owner_id: string;
      owner_display_name: string;
      owner_verified: boolean;
    }>(
      `SELECT p.id, p.slug, p.title, p.description, p.transaction_type, p.property_type, p.tenure_type,
              p.price_ngwee::text, p.price_period, p.deposit_ngwee::text, p.suburb_area,
              p.bedrooms, p.bathrooms, p.area_sqm::text, p.area_hectares::text,
              p.furnished, p.has_borehole, p.has_solar_backup, p.has_wall_fence,
              p.status, p.image_urls, p.latitude, p.longitude, p.gps_verified, p.gps_source, p.created_at,
              d.code AS district_code, d.name AS district_name,
              u.id AS owner_id,
              COALESCE(up.display_name, 'Verified Property Owner') AS owner_display_name,
              (u.verification_status = 'verified_active') AS owner_verified
       FROM properties p
       INNER JOIN districts d ON d.id = p.district_id
       INNER JOIN users u ON u.id = p.owner_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE p.status <> 'archived' AND ${isUuid ? 'p.id = $1::uuid' : 'p.slug = $1'}`,
      [key]
    );

    const r = rows.rows[0];
    if (!r) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property listing not found.');

    res.json({
      success: true,
      message: 'Property details retrieved.',
      correlationId: req.correlationId,
      data: {
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description,
        transactionType: r.transaction_type,
        propertyType: r.property_type,
        tenureType: r.tenure_type,
        priceNgwee: Number(r.price_ngwee),
        pricePeriod: r.price_period,
        depositNgwee: r.deposit_ngwee ? Number(r.deposit_ngwee) : null,
        suburbArea: r.suburb_area,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        areaSqm: r.area_sqm ? Number(r.area_sqm) : null,
        areaHectares: r.area_hectares ? Number(r.area_hectares) : null,
        furnished: r.furnished,
        hasBorehole: r.has_borehole,
        hasSolarBackup: r.has_solar_backup,
        hasWallFence: r.has_wall_fence,
        status: r.status,
        imageUrls: Array.isArray(r.image_urls) ? r.image_urls : [],
        latitude: r.latitude,
        longitude: r.longitude,
        gpsVerified: Boolean(r.gps_verified),
        gpsSource: r.gps_source ?? 'suburb_researched',
        districtCode: r.district_code,
        districtName: r.district_name,
        owner: {
          id: r.owner_id,
          displayName: r.owner_display_name,
          verified: r.owner_verified,
        },
        createdAt: r.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.patch('/:id/location', authenticateRequired, async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      throw new AppError(400, 'INVALID_PROPERTY_ID', 'Invalid property ID.');
    }

    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    const gpsSourceRaw = typeof req.body?.gpsSource === 'string' ? req.body.gpsSource.trim() : 'map_pin';
    const allowedSources = new Set(['map_pin', 'device_gps', 'google_maps_link', 'suburb_preset', 'manual_entry', 'admin_verified']);
    const gpsSource = allowedSources.has(gpsSourceRaw) ? gpsSourceRaw : 'map_pin';

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError(400, 'INVALID_COORDINATES', 'Valid decimal latitude and longitude are required.');
    }
    // Validate within Zambia geographic bounds (Lat: -18.2 to -8.1, Lng: 21.8 to 33.9)
    if (lat < -18.2 || lat > -8.1 || lng < 21.8 || lng > 33.9) {
      throw new AppError(
        400,
        'COORDINATES_OUT_OF_ZAMBIA',
        'Coordinates must fall within Zambia (Latitude between -18.2 and -8.1, Longitude between 21.8 and 33.9).'
      );
    }

    const actor = req.authUser!;
    const isAdmin =
      hasPermission(actor.roles as never, 'config:manage') ||
      actor.roles.includes('superadmin') ||
      actor.roles.includes('moderator');

    const updated = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string; owner_id: string; slug: string; title: string }>(
        `SELECT id, owner_id, slug, title FROM properties WHERE id = $1 LIMIT 1`,
        [id]
      );
      const prop = existing.rows[0];
      if (!prop) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
      if (prop.owner_id !== actor.id && !isAdmin) {
        throw new AppError(403, 'FORBIDDEN', 'Only the property owner or an administrator can update GPS coordinates.');
      }

      const upd = await client.query<{
        id: string;
        slug: string;
        latitude: number;
        longitude: number;
        gps_verified: boolean;
        gps_source: string;
      }>(
        `UPDATE properties
         SET latitude = $2,
             longitude = $3,
             location = ST_SetSRID(ST_MakePoint($3, $2), 4326),
             gps_verified = TRUE,
             gps_source = $4,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, slug, latitude, longitude, gps_verified, gps_source`,
        [id, Number(lat.toFixed(6)), Number(lng.toFixed(6)), isAdmin ? 'admin_verified' : gpsSource]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'property.gps_updated', 'property', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          actor.roles[0] ?? 'verified_seller',
          id,
          req.correlationId,
          JSON.stringify({ slug: prop.slug, latitude: lat, longitude: lng, gpsSource }),
        ]
      );

      return upd.rows[0]!;
    });

    res.json({
      success: true,
      message: 'Property GPS coordinates updated and verified on the GIS map.',
      data: {
        id: updated.id,
        slug: updated.slug,
        latitude: updated.latitude,
        longitude: updated.longitude,
        gpsVerified: updated.gps_verified,
        gpsSource: updated.gps_source,
      },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post('/', authenticateRequired, requireVerifiedTrader('sell'), async (req, res, next) => {
  try {
    const input = createPropertySchema.parse(req.body);
    const ownerId = req.authUser!.id;

    const distRes = await query<{ id: string }>(
      `SELECT id FROM districts WHERE code = $1 AND is_active = TRUE`,
      [input.districtCode.toUpperCase()]
    );
    if (!distRes.rows[0]) {
      throw new AppError(400, 'INVALID_DISTRICT', 'Selected district is not active.');
    }

    const slugBase = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    const slug = `${slugBase}-${crypto.randomBytes(4).toString('hex')}`;

    const ins = await query<{ id: string; slug: string }>(
      `INSERT INTO properties (
         owner_id, district_id, slug, title, description, transaction_type, property_type,
         tenure_type, price_ngwee, price_period, deposit_ngwee, suburb_area,
         bedrooms, bathrooms, area_sqm, area_hectares,
         furnished, has_borehole, has_solar_backup, has_wall_fence, status, image_urls
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'active',$21::jsonb)
       RETURNING id, slug`,
      [
        ownerId,
        distRes.rows[0].id,
        slug,
        input.title,
        input.description,
        input.transactionType,
        input.propertyType,
        input.tenureType,
        input.priceNgwee,
        input.pricePeriod,
        input.depositNgwee ?? null,
        input.suburbArea,
        input.bedrooms ?? null,
        input.bathrooms ?? null,
        input.areaSqm ?? null,
        input.areaHectares ?? null,
        input.furnished,
        input.hasBorehole,
        input.hasSolarBackup,
        input.hasWallFence,
        JSON.stringify(input.imageUrls),
      ]
    );

    void notifyMatchingSavedSearches({
      scope: 'real_estate',
      ownerUserId: ownerId,
      title: input.title,
      description: input.description,
      categoryCode: input.propertyType,
      districtCode: input.districtCode,
      priceNgwee: input.priceNgwee,
      linkHref: `/real-estate/${ins.rows[0]!.slug}`,
    }).catch(() => undefined);

    res.status(201).json({
      success: true,
      message: 'Property published to Real Estate & Land marketplace.',
      correlationId: req.correlationId,
      data: ins.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.patch('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const input = updatePropertySchema.parse(req.body);
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const existing = await query<{ id: string; owner_id: string }>(
      `SELECT id, owner_id FROM properties WHERE id = $1::uuid`,
      [req.params.id]
    );
    if (!existing.rows[0]) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
    if (!isAdmin && existing.rows[0].owner_id !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the property owner can edit this listing.');
    }

    let districtId: string | null = null;
    if (input.districtCode) {
      const distRes = await query<{ id: string }>(`SELECT id FROM districts WHERE code = $1`, [
        input.districtCode.toUpperCase(),
      ]);
      districtId = distRes.rows[0]?.id ?? null;
    }

    const upd = await query<{ id: string; slug: string; status: string }>(
      `UPDATE properties
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           district_id = COALESCE($3, district_id),
           suburb_area = COALESCE($4, suburb_area),
           transaction_type = COALESCE($5, transaction_type),
           property_type = COALESCE($6, property_type),
           tenure_type = COALESCE($7, tenure_type),
           price_ngwee = COALESCE($8, price_ngwee),
           price_period = COALESCE($9, price_period),
           deposit_ngwee = COALESCE($10, deposit_ngwee),
           bedrooms = COALESCE($11, bedrooms),
           bathrooms = COALESCE($12, bathrooms),
           area_sqm = COALESCE($13, area_sqm),
           area_hectares = COALESCE($14, area_hectares),
           furnished = COALESCE($15, furnished),
           has_borehole = COALESCE($16, has_borehole),
           has_solar_backup = COALESCE($17, has_solar_backup),
           has_wall_fence = COALESCE($18, has_wall_fence),
           status = COALESCE($19, status),
           image_urls = COALESCE($20::jsonb, image_urls),
           updated_at = NOW()
       WHERE id = $21::uuid
       RETURNING id, slug, status`,
      [
        input.title ?? null,
        input.description ?? null,
        districtId,
        input.suburbArea ?? null,
        input.transactionType ?? null,
        input.propertyType ?? null,
        input.tenureType ?? null,
        input.priceNgwee ?? null,
        input.pricePeriod ?? null,
        input.depositNgwee ?? null,
        input.bedrooms ?? null,
        input.bathrooms ?? null,
        input.areaSqm ?? null,
        input.areaHectares ?? null,
        input.furnished ?? null,
        input.hasBorehole ?? null,
        input.hasSolarBackup ?? null,
        input.hasWallFence ?? null,
        input.status ?? null,
        input.imageUrls ? JSON.stringify(input.imageUrls) : null,
        req.params.id,
      ]
    );

    res.json({
      success: true,
      message: 'Property updated successfully.',
      correlationId: req.correlationId,
      data: upd.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.delete('/:id', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const upd = await query<{ id: string }>(
      `UPDATE properties SET status = 'archived', updated_at = NOW()
       WHERE id = $1::uuid AND ($2::boolean = TRUE OR owner_id = $3)
       RETURNING id`,
      [req.params.id, isAdmin, actor.id]
    );
    if (!upd.rows[0]) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');

    res.json({
      success: true,
      message: 'Property archived.',
      correlationId: req.correlationId,
      data: { id: upd.rows[0].id, status: 'archived' },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post('/:id/inquiries', authenticateRequired, requireVerifiedTrader('buy'), async (req, res, next) => {
  try {
    const input = createPropertyInquirySchema.parse(req.body);
    const applicantId = req.authUser!.id;

    const pRes = await query<{ id: string; owner_id: string; title: string; status: string }>(
      `SELECT id, owner_id, title, status FROM properties WHERE id = $1::uuid`,
      [req.params.id]
    );
    const prop = pRes.rows[0];
    if (!prop || prop.status === 'archived' || prop.status === 'sold' || prop.status === 'rented') {
      throw new AppError(404, 'PROPERTY_UNAVAILABLE', 'This property is no longer available.');
    }
    if (prop.owner_id === applicantId) {
      throw new AppError(403, 'SELF_INQUIRY_PROHIBITED', 'You cannot submit an inquiry on your own property.');
    }

    const created = await withTransaction(async (client) => {
      const ins = await client.query<{ id: string }>(
        `INSERT INTO property_inquiries (
           property_id, applicant_id, owner_id, inquiry_type,
           proposed_amount_ngwee, preferred_date, lease_months, message
         ) VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8)
         RETURNING id`,
        [
          prop.id,
          applicantId,
          prop.owner_id,
          input.inquiryType,
          input.proposedAmountNgwee ?? null,
          input.preferredDate ?? null,
          input.leaseMonths ?? null,
          input.message,
        ]
      );

      const label =
        input.inquiryType === 'purchase_offer'
          ? 'Purchase Offer'
          : input.inquiryType === 'rental_application'
            ? 'Rental Application'
            : 'Viewing Request';

      await createNotification(
        {
          userId: prop.owner_id,
          category: 'offer',
          title: `New ${label}: ${prop.title}`,
          body: input.message.slice(0, 120),
          linkHref: '/real-estate',
        },
        client
      );

      return ins.rows[0]!;
    });

    res.status(201).json({
      success: true,
      message: 'Your property request has been sent to the verified owner.',
      correlationId: req.correlationId,
      data: { inquiryId: created.id, status: 'pending' },
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post('/inquiries/:inquiryId/respond', authenticateRequired, async (req, res, next) => {
  try {
    const input = respondPropertyInquirySchema.parse(req.body);
    const actor = req.authUser!;
    const isAdmin = hasPermission(actor.roles, 'config:manage');

    const result = await withTransaction(async (client) => {
      const iRes = await client.query<{
        id: string;
        property_id: string;
        applicant_id: string;
        owner_id: string;
        inquiry_type: string;
      }>(`SELECT id, property_id, applicant_id, owner_id, inquiry_type FROM property_inquiries WHERE id = $1::uuid`, [
        req.params.inquiryId,
      ]);
      const inq = iRes.rows[0];
      if (!inq) throw new AppError(404, 'INQUIRY_NOT_FOUND', 'Property inquiry not found.');
      if (!isAdmin && inq.owner_id !== actor.id) {
        throw new AppError(403, 'FORBIDDEN', 'Only the property owner can respond to this inquiry.');
      }

      await client.query(
        `UPDATE property_inquiries SET status = $1, owner_response = $2, updated_at = NOW() WHERE id = $3`,
        [input.decision, input.ownerResponse, inq.id]
      );

      if (input.decision === 'accepted' && inq.inquiry_type !== 'viewing_request') {
        await client.query(`UPDATE properties SET status = 'under_offer', updated_at = NOW() WHERE id = $1`, [
          inq.property_id,
        ]);
      }

      await createNotification(
        {
          userId: inq.applicant_id,
          category: 'offer',
          title: `Property Request ${input.decision === 'accepted' ? 'Accepted' : 'Updated'}`,
          body: input.ownerResponse,
          linkHref: '/real-estate',
        },
        client
      );

      return { id: inq.id, status: input.decision };
    });

    res.json({
      success: true,
      message: `Property inquiry marked as ${result.status}.`,
      correlationId: req.correlationId,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});
