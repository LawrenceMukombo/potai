import { Router } from 'express';
import { updateSiteConfigSchema } from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const siteConfigRouter = Router();

interface SiteSettingsRow {
  id: string;
  brand_name: string;
  brand_primary_word: string;
  brand_accent_word: string;
  tagline: string;
  hero_announcement: string | null;
  support_email: string;
  support_phone: string;
  primary_color_hex: string;
  accent_color_hex: string;
  highlight_color_hex: string;
  enable_real_estate: boolean;
  enable_auctions: boolean;
  enable_make_offer: boolean;
  enable_video_tours: boolean;
  enable_mobile_install_prompt: boolean;
  default_low_data_mode: boolean;
  default_commission_bps: number;
  collection_desk_name: string;
  compliance_notice: string;
  updated_at: Date;
}

function mapSiteSettings(row: SiteSettingsRow) {
  return {
    brandName: row.brand_name,
    brandPrimaryWord: row.brand_primary_word,
    brandAccentWord: row.brand_accent_word,
    tagline: row.tagline,
    heroAnnouncement: row.hero_announcement ?? '',
    supportEmail: row.support_email,
    supportPhone: row.support_phone,
    primaryColorHex: row.primary_color_hex,
    accentColorHex: row.accent_color_hex,
    highlightColorHex: row.highlight_color_hex,
    enableRealEstate: row.enable_real_estate,
    enableAuctions: row.enable_auctions,
    enableMakeOffer: row.enable_make_offer,
    enableVideoTours: row.enable_video_tours,
    enableMobileInstallPrompt: row.enable_mobile_install_prompt,
    defaultLowDataMode: row.default_low_data_mode,
    defaultCommissionBps: row.default_commission_bps,
    collectionDeskName: row.collection_desk_name,
    complianceNotice: config.protectedPaymentLive
      ? 'Operated under Zambian Data Protection Act No. 3 of 2021 standards. Bank of Zambia (BoZ) Live Protected Escrow Payments are active for MTN MoMo, Airtel Money, Zamtel Kwacha, Cards, and Bank EFT.'
      : row.compliance_notice,
    updatedAt: row.updated_at,
    mandatoryComplianceLocks: {
      age18PlusEnforced: true,
      kycAndSimOwnershipRequired: true,
      phonePrivacyRedactionEnforced: true,
      nonCustodialBozGateActive: !config.protectedPaymentLive,
      bozProtectedPaymentsLive: config.protectedPaymentLive,
      dataProtectionActZambia2021: true,
    },
  };
}

function requireConfigAdmin(roles: readonly string[]) {
  if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin')) {
    throw new AppError(403, 'FORBIDDEN', 'Configuration Administrator privileges are required.');
  }
}

/**
 * GET /api/v1/site-config
 * Public read-only endpoint returning safe branding, module toggles, and compliance notices.
 */
siteConfigRouter.get('/', async (req, res, next) => {
  try {
    const result = await query<SiteSettingsRow>(
      `SELECT id, brand_name, brand_primary_word, brand_accent_word, tagline, hero_announcement,
              support_email, support_phone, primary_color_hex, accent_color_hex, highlight_color_hex,
              enable_real_estate, enable_auctions, enable_make_offer, enable_video_tours,
              enable_mobile_install_prompt, default_low_data_mode, default_commission_bps,
              collection_desk_name, compliance_notice, updated_at
       FROM site_settings
       WHERE id = 'default'`
    );

    const row = result.rows[0];
    if (!row) {
      throw new AppError(500, 'SITE_CONFIG_MISSING', 'Site configuration record is not initialized.');
    }

    res.json({
      success: true,
      message: 'Site configuration retrieved.',
      correlationId: req.correlationId,
      data: mapSiteSettings(row),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/site-config
 * Updates application-level branding, module toggles, and compliance notices with immutable audit trail.
 */
siteConfigRouter.patch('/', authenticateRequired, async (req, res, next) => {
  try {
    requireConfigAdmin(req.authUser!.roles);
    const input = updateSiteConfigSchema.parse(req.body);
    const actor = req.authUser!;

    const updated = await withTransaction(async (client) => {
      const upd = await client.query<SiteSettingsRow>(
        `UPDATE site_settings
         SET brand_name = COALESCE($1, brand_name),
             brand_primary_word = COALESCE($2, brand_primary_word),
             brand_accent_word = COALESCE($3, brand_accent_word),
             tagline = COALESCE($4, tagline),
             hero_announcement = CASE WHEN $5::boolean THEN $6 ELSE hero_announcement END,
             support_email = COALESCE($7, support_email),
             support_phone = COALESCE($8, support_phone),
             primary_color_hex = COALESCE($9, primary_color_hex),
             accent_color_hex = COALESCE($10, accent_color_hex),
             highlight_color_hex = COALESCE($11, highlight_color_hex),
             enable_real_estate = COALESCE($12, enable_real_estate),
             enable_auctions = COALESCE($13, enable_auctions),
             enable_make_offer = COALESCE($14, enable_make_offer),
             enable_video_tours = COALESCE($15, enable_video_tours),
             enable_mobile_install_prompt = COALESCE($16, enable_mobile_install_prompt),
             default_low_data_mode = COALESCE($17, default_low_data_mode),
             default_commission_bps = COALESCE($18, default_commission_bps),
             collection_desk_name = COALESCE($19, collection_desk_name),
             compliance_notice = COALESCE($20, compliance_notice),
             updated_by = $21::uuid,
             updated_at = NOW()
         WHERE id = 'default'
         RETURNING id, brand_name, brand_primary_word, brand_accent_word, tagline, hero_announcement,
                   support_email, support_phone, primary_color_hex, accent_color_hex, highlight_color_hex,
                   enable_real_estate, enable_auctions, enable_make_offer, enable_video_tours,
                   enable_mobile_install_prompt, default_low_data_mode, default_commission_bps,
                   collection_desk_name, compliance_notice, updated_at`,
        [
          input.brandName ?? null,
          input.brandPrimaryWord ?? null,
          input.brandAccentWord ?? null,
          input.tagline ?? null,
          input.heroAnnouncement !== undefined,
          input.heroAnnouncement === '' ? null : (input.heroAnnouncement ?? null),
          input.supportEmail ?? null,
          input.supportPhone ?? null,
          input.primaryColorHex ?? null,
          input.accentColorHex ?? null,
          input.highlightColorHex ?? null,
          input.enableRealEstate ?? null,
          input.enableAuctions ?? null,
          input.enableMakeOffer ?? null,
          input.enableVideoTours ?? null,
          input.enableMobileInstallPrompt ?? null,
          input.defaultLowDataMode ?? null,
          input.defaultCommissionBps ?? null,
          input.collectionDeskName ?? null,
          input.complianceNotice ?? null,
          actor.id,
        ]
      );

      const changedKeys = Object.keys(input).filter((k) => input[k as keyof typeof input] !== undefined);
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'site_config_updated', 'site_settings', 'default', $3, $4::jsonb)`,
        [actor.id, actor.roles[0] ?? 'config_admin', req.correlationId, JSON.stringify({ changedKeys })]
      );

      return upd.rows[0]!;
    });

    res.json({
      success: true,
      message: 'Site configuration updated and audited.',
      correlationId: req.correlationId,
      data: mapSiteSettings(updated),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/site-config/audit
 * Lists recent site configuration change audit entries.
 */
siteConfigRouter.get('/audit', authenticateRequired, async (req, res, next) => {
  try {
    requireConfigAdmin(req.authUser!.roles);
    const rows = await query<{
      id: string;
      action: string;
      actor_role: string | null;
      actor_name: string | null;
      metadata_json: Record<string, unknown>;
      created_at: Date;
    }>(
      `SELECT a.id, a.action, a.actor_role, COALESCE(p.display_name, u.email, 'Administrator') AS actor_name,
              a.metadata_json, a.created_at
       FROM audit_events a
       LEFT JOIN users u ON u.id = a.actor_user_id
       LEFT JOIN user_profiles p ON p.user_id = a.actor_user_id
       WHERE a.resource_type = 'site_settings'
       ORDER BY a.created_at DESC
       LIMIT 20`
    );

    res.json({
      success: true,
      message: 'Site configuration audit log retrieved.',
      correlationId: req.correlationId,
      data: {
        events: rows.rows.map((e) => ({
          id: e.id,
          action: e.action,
          actorRole: e.actor_role,
          actorName: e.actor_name,
          metadata: e.metadata_json,
          createdAt: e.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});
