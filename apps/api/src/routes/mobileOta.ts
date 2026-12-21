import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const mobileOtaRouter = Router();

interface OtaReleaseRow {
  id: string;
  version: string;
  channel: 'production' | 'staging' | 'beta';
  platform: 'android' | 'ios' | 'all';
  target_url: string;
  min_native_version: string;
  release_notes: string;
  is_mandatory: boolean;
  is_active: boolean;
  sha256_checksum: string | null;
  published_by: string | null;
  publisher_name?: string | null;
  created_at: Date;
  updated_at: Date;
}

const createOtaReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+([.-][0-9A-Za-z.-]+)?$/, 'Version must follow semantic versioning (e.g. 1.0.1 or 1.1.0).'),
  channel: z.enum(['production', 'staging', 'beta']).default('production'),
  platform: z.enum(['android', 'ios', 'all']).default('android'),
  targetUrl: z
    .string()
    .trim()
    .url('Target URL must be a valid HTTPS URL.')
    .refine((u) => u.startsWith('https://') || u.startsWith('http://localhost'), {
      message: 'Target URL must use HTTPS.',
    })
    .default('https://potai.lamtoninvestments.com'),
  minNativeVersion: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+$/, 'Minimum native version must be semver (e.g. 1.0.0).')
    .default('1.0.0'),
  releaseNotes: z.string().trim().min(3).max(1000),
  isMandatory: z.boolean().default(false),
  sha256Checksum: z.string().trim().max(128).optional().nullable(),
});

function compareSemver(a: string, b: string): number {
  const pa = a.split('-')[0]!.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('-')[0]!.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function mapRelease(row: OtaReleaseRow) {
  return {
    id: row.id,
    version: row.version,
    channel: row.channel,
    platform: row.platform,
    targetUrl: row.target_url,
    minNativeVersion: row.min_native_version,
    releaseNotes: row.release_notes,
    isMandatory: row.is_mandatory,
    isActive: row.is_active,
    sha256Checksum: row.sha256_checksum,
    publishedBy: row.published_by,
    publisherName: row.publisher_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function ensureAdminConfigAccess(roles: readonly string[]) {
  if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin')) {
    throw new AppError(403, 'FORBIDDEN', 'Only platform administrators can manage mobile OTA releases.');
  }
}

// Public manifest endpoint checked by Potai Android/iOS apps
mobileOtaRouter.get('/manifest', async (req, res, next) => {
  try {
    const platformRaw = String(req.query.platform ?? 'android').toLowerCase();
    const platform = platformRaw === 'ios' ? 'ios' : 'android';
    const channelRaw = String(req.query.channel ?? 'production').toLowerCase();
    const channel = channelRaw === 'staging' || channelRaw === 'beta' ? channelRaw : 'production';
    const currentVersion = String(req.query.currentVersion ?? '1.0.0').trim();
    const nativeVersion = String(req.query.nativeVersion ?? '1.0.0').trim();

    const result = await query<OtaReleaseRow>(
      `SELECT *
       FROM mobile_ota_releases
       WHERE is_active = TRUE
         AND channel = $1
         AND (platform = $2 OR platform = 'all')
       ORDER BY created_at DESC
       LIMIT 1`,
      [channel, platform]
    );

    const latest = result.rows[0] ?? null;
    const updateAvailable = latest ? compareSemver(latest.version, currentVersion) > 0 : false;
    const nativeUpgradeRequired = latest ? compareSemver(latest.min_native_version, nativeVersion) > 0 : false;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      message: 'Mobile OTA manifest retrieved.',
      data: {
        platform,
        channel,
        currentVersion,
        updateAvailable,
        nativeUpgradeRequired,
        latestRelease: latest ? mapRelease(latest) : null,
        serverTimeUtc: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: list all historical and active OTA releases
mobileOtaRouter.get('/releases', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminConfigAccess(req.authUser!.roles);

    const result = await query<OtaReleaseRow>(
      `SELECT r.*, u.full_name AS publisher_name
       FROM mobile_ota_releases r
       LEFT JOIN users u ON u.id = r.published_by
       ORDER BY r.created_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      message: 'Mobile OTA releases retrieved.',
      data: {
        releases: result.rows.map(mapRelease),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: publish a new versioned OTA release (preserves history, never overwrites old versions)
mobileOtaRouter.post('/releases', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminConfigAccess(req.authUser!.roles);
    const parsed = createOtaReleaseSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid OTA release payload.');
    }

    const input = parsed.data;
    const created = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM mobile_ota_releases WHERE platform = $1 AND channel = $2 AND version = $3`,
        [input.platform, input.channel, input.version]
      );
      if (existing.rows[0]) {
        throw new AppError(
          409,
          'VERSION_ALREADY_EXISTS',
          `Version ${input.version} already exists for ${input.platform}/${input.channel}. Increment the version number to preserve release history.`
        );
      }

      // Deactivate previous active release for this platform+channel (history preserved)
      await client.query(
        `UPDATE mobile_ota_releases
         SET is_active = FALSE, updated_at = NOW()
         WHERE platform = $1 AND channel = $2 AND is_active = TRUE`,
        [input.platform, input.channel]
      );

      const ins = await client.query<OtaReleaseRow>(
        `INSERT INTO mobile_ota_releases (
           version, channel, platform, target_url, min_native_version,
           release_notes, is_mandatory, is_active, sha256_checksum, published_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8,$9)
         RETURNING *`,
        [
          input.version,
          input.channel,
          input.platform,
          input.targetUrl,
          input.minNativeVersion,
          input.releaseNotes,
          input.isMandatory,
          input.sha256Checksum ?? null,
          req.authUser!.id,
        ]
      );

      return ins.rows[0]!;
    });

    res.status(201).json({
      success: true,
      message: `OTA release v${created.version} published to ${created.platform} (${created.channel}).`,
      data: {
        release: mapRelease(created),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: one-click safe rollback to any previous release version
mobileOtaRouter.post('/releases/:id/rollback', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminConfigAccess(req.authUser!.roles);
    const id = String(req.params.id ?? '');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid release ID.');
    }

    const activated = await withTransaction(async (client) => {
      const targetRes = await client.query<OtaReleaseRow>(
        `SELECT * FROM mobile_ota_releases WHERE id = $1 LIMIT 1`,
        [id]
      );
      const target = targetRes.rows[0];
      if (!target) {
        throw new AppError(404, 'NOT_FOUND', 'OTA release not found.');
      }

      await client.query(
        `UPDATE mobile_ota_releases
         SET is_active = FALSE, updated_at = NOW()
         WHERE platform = $1 AND channel = $2 AND is_active = TRUE`,
        [target.platform, target.channel]
      );

      const upd = await client.query<OtaReleaseRow>(
        `UPDATE mobile_ota_releases
         SET is_active = TRUE, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id]
      );
      return upd.rows[0]!;
    });

    res.json({
      success: true,
      message: `Rolled back active ${activated.platform}/${activated.channel} OTA release to v${activated.version}.`,
      data: {
        release: mapRelease(activated),
      },
    });
  } catch (err) {
    next(err);
  }
});
