import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const feedbackRouter = Router();

const createFeedbackSchema = z.object({
  testerName: z.string().trim().min(2, 'Please enter your name or nickname.').max(120),
  testerContact: z.string().trim().max(120).optional().nullable(),
  deviceType: z.enum(['android_apk', 'ios_mobile', 'mobile_web', 'desktop_web']).default('android_apk'),
  overallRating: z.number().int().min(1).max(5),
  easeOfUseRating: z.number().int().min(1).max(5),
  speedRating: z.number().int().min(1).max(5),
  designRating: z.number().int().min(1).max(5),
  npsScore: z.number().int().min(0).max(10).default(8),
  favoriteFeature: z.string().trim().max(500).default(''),
  mostWantedFeature: z.string().trim().max(500).default(''),
  issuesEncountered: z.string().trim().max(1000).default(''),
  expectationsMet: z.enum(['exceeded', 'fully_met', 'mostly_met', 'needs_work']).default('mostly_met'),
  additionalComments: z.string().trim().max(1500).default(''),
  appVersion: z.string().trim().max(40).default('1.0.0'),
});

function ensureAdminAccess(roles: readonly string[]) {
  if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin') && !roles.includes('moderator')) {
    throw new AppError(403, 'FORBIDDEN', 'Administrator privileges required to manage tester feedback.');
  }
}

// Public: submit tester feedback & ratings (deduplicates accidental rapid repeat taps within 3 minutes)
feedbackRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid feedback submission.');
    }

    const input = parsed.data;

    // Prevent accidental rapid double-tap duplicates from the same tester within 3 minutes
    const recentDup = await query<{ id: string }>(
      `SELECT id FROM tester_feedback
       WHERE status = 'active'
         AND LOWER(TRIM(tester_name)) = LOWER(TRIM($1))
         AND COALESCE(LOWER(TRIM(tester_contact)), '') = COALESCE(LOWER(TRIM($2)), '')
         AND created_at >= NOW() - INTERVAL '3 minutes'
       ORDER BY created_at DESC
       LIMIT 1`,
      [input.testerName, input.testerContact ?? '']
    );

    if (recentDup.rows[0]) {
      const upd = await query<{ id: string; tester_name: string; overall_rating: number; created_at: Date }>(
        `UPDATE tester_feedback
         SET overall_rating = $2,
             ease_of_use_rating = $3,
             speed_rating = $4,
             design_rating = $5,
             nps_score = $6,
             favorite_feature = CASE WHEN LENGTH($7) > 0 THEN $7 ELSE favorite_feature END,
             most_wanted_feature = CASE WHEN LENGTH($8) > 0 THEN $8 ELSE most_wanted_feature END,
             issues_encountered = CASE WHEN LENGTH($9) > 0 THEN $9 ELSE issues_encountered END,
             expectations_met = $10,
             additional_comments = CASE WHEN LENGTH($11) > 0 THEN $11 ELSE additional_comments END
         WHERE id = $1
         RETURNING id, tester_name, overall_rating, created_at`,
        [
          recentDup.rows[0].id,
          input.overallRating,
          input.easeOfUseRating,
          input.speedRating,
          input.designRating,
          input.npsScore,
          input.favoriteFeature,
          input.mostWantedFeature,
          input.issuesEncountered,
          input.expectationsMet,
          input.additionalComments,
        ]
      );
      res.status(200).json({
        success: true,
        message: 'Thank you! Your recent review has been updated cleanly (duplicate prevented).',
        data: {
          id: upd.rows[0]!.id,
          testerName: upd.rows[0]!.tester_name,
          overallRating: upd.rows[0]!.overall_rating,
          createdAt: upd.rows[0]!.created_at,
        },
      });
      return;
    }

    const inserted = await query<{
      id: string;
      tester_name: string;
      overall_rating: number;
      created_at: Date;
    }>(
      `INSERT INTO tester_feedback (
         user_id, tester_name, tester_contact, device_type,
         overall_rating, ease_of_use_rating, speed_rating, design_rating, nps_score,
         favorite_feature, most_wanted_feature, issues_encountered, expectations_met,
         additional_comments, app_version, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'active')
       RETURNING id, tester_name, overall_rating, created_at`,
      [
        req.authUser?.id ?? null,
        input.testerName,
        input.testerContact ?? null,
        input.deviceType,
        input.overallRating,
        input.easeOfUseRating,
        input.speedRating,
        input.designRating,
        input.npsScore,
        input.favoriteFeature,
        input.mostWantedFeature,
        input.issuesEncountered,
        input.expectationsMet,
        input.additionalComments,
        input.appVersion,
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Thank you! Your feedback has been recorded to help improve Potai.',
      data: {
        id: inserted.rows[0]!.id,
        testerName: inserted.rows[0]!.tester_name,
        overallRating: inserted.rows[0]!.overall_rating,
        createdAt: inserted.rows[0]!.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Public: summary statistics & recent active tester reviews (excludes archived entries)
feedbackRouter.get('/summary', async (_req, res, next) => {
  try {
    const statsRes = await query<{
      total_count: string;
      avg_overall: string | null;
      avg_ease: string | null;
      avg_speed: string | null;
      avg_design: string | null;
      avg_nps: string | null;
    }>(
      `SELECT
         COUNT(*)::text AS total_count,
         ROUND(AVG(overall_rating)::numeric, 2)::text AS avg_overall,
         ROUND(AVG(ease_of_use_rating)::numeric, 2)::text AS avg_ease,
         ROUND(AVG(speed_rating)::numeric, 2)::text AS avg_speed,
         ROUND(AVG(design_rating)::numeric, 2)::text AS avg_design,
         ROUND(AVG(nps_score)::numeric, 1)::text AS avg_nps
       FROM tester_feedback
       WHERE status = 'active'`
    );

    const recentRes = await query<{
      id: string;
      tester_name: string;
      device_type: string;
      overall_rating: number;
      expectations_met: string;
      favorite_feature: string;
      most_wanted_feature: string;
      additional_comments: string;
      app_version: string;
      created_at: Date;
    }>(
      `SELECT id, tester_name, device_type, overall_rating, expectations_met,
              favorite_feature, most_wanted_feature, additional_comments, app_version, created_at
       FROM tester_feedback
       WHERE status = 'active'
       ORDER BY created_at DESC
       LIMIT 12`
    );

    const s = statsRes.rows[0]!;
    res.json({
      success: true,
      message: 'Tester feedback summary retrieved.',
      data: {
        totalReviews: Number(s.total_count ?? 0),
        averageOverallRating: Number(s.avg_overall ?? 0),
        averageEaseOfUse: Number(s.avg_ease ?? 0),
        averageSpeed: Number(s.avg_speed ?? 0),
        averageDesign: Number(s.avg_design ?? 0),
        averageNps: Number(s.avg_nps ?? 0),
        recentReviews: recentRes.rows.map((r) => ({
          id: r.id,
          testerName: r.tester_name,
          deviceType: r.device_type,
          overallRating: r.overall_rating,
          expectationsMet: r.expectations_met,
          favoriteFeature: r.favorite_feature,
          mostWantedFeature: r.most_wanted_feature,
          additionalComments: r.additional_comments,
          appVersion: r.app_version,
          createdAt: r.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: full feedback list with duplicate detection & status filter
feedbackRouter.get('/admin', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminAccess(req.authUser!.roles);

    const rowsRes = await query<{
      id: string;
      tester_name: string;
      tester_contact: string | null;
      device_type: string;
      overall_rating: number;
      ease_of_use_rating: number;
      speed_rating: number;
      design_rating: number;
      nps_score: number;
      favorite_feature: string;
      most_wanted_feature: string;
      issues_encountered: string;
      expectations_met: string;
      additional_comments: string;
      app_version: string;
      status: 'active' | 'archived';
      archived_at: Date | null;
      created_at: Date;
    }>(`SELECT * FROM tester_feedback ORDER BY created_at DESC LIMIT 300`);

    // Detect active duplicates by normalized (tester_name + tester_contact)
    const activeCounts = new Map<string, number>();
    for (const r of rowsRes.rows) {
      if (r.status !== 'active') continue;
      const key = `${r.tester_name.trim().toLowerCase()}|${(r.tester_contact ?? '').trim().toLowerCase()}`;
      activeCounts.set(key, (activeCounts.get(key) ?? 0) + 1);
    }

    const enriched = rowsRes.rows.map((r) => {
      const key = `${r.tester_name.trim().toLowerCase()}|${(r.tester_contact ?? '').trim().toLowerCase()}`;
      return {
        ...r,
        is_duplicate_group: r.status === 'active' && (activeCounts.get(key) ?? 0) > 1,
      };
    });

    res.json({
      success: true,
      message: 'All tester feedback entries retrieved.',
      data: { feedback: enriched },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: soft-archive or restore a single feedback item (reversible, audited)
feedbackRouter.patch('/admin/:id/archive', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminAccess(req.authUser!.roles);
    const id = String(req.params.id ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid feedback ID.');
    }

    const archive = req.body?.archived !== false;
    const nextStatus = archive ? 'archived' : 'active';

    const upd = await withTransaction(async (client) => {
      const resUpd = await client.query<{ id: string; status: string }>(
        `UPDATE tester_feedback
         SET status = $2,
             archived_at = CASE WHEN $2 = 'archived' THEN NOW() ELSE NULL END,
             archived_by = CASE WHEN $2 = 'archived' THEN $3::uuid ELSE NULL END
         WHERE id = $1
         RETURNING id, status`,
        [id, nextStatus, req.authUser!.id]
      );
      if (!resUpd.rows[0]) throw new AppError(404, 'NOT_FOUND', 'Feedback entry not found.');

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, $3, 'tester_feedback', $4::text, $5, $6::jsonb)`,
        [
          req.authUser!.id,
          req.authUser!.roles[0] ?? 'superadmin',
          archive ? 'feedback.archived' : 'feedback.restored',
          id,
          req.correlationId,
          JSON.stringify({ status: nextStatus }),
        ]
      );

      return resUpd.rows[0];
    });

    res.json({
      success: true,
      message: archive ? 'Feedback entry archived (excluded from ratings).' : 'Feedback entry restored to active.',
      data: upd,
    });
  } catch (err) {
    next(err);
  }
});

// Admin: one-click safe soft-archive of all duplicate submissions (keeps richest/latest entry per tester)
feedbackRouter.post('/admin/archive-duplicates', authenticateRequired, async (req, res, next) => {
  try {
    ensureAdminAccess(req.authUser!.roles);

    const archivedCount = await withTransaction(async (client) => {
      const activeRes = await client.query<{
        id: string;
        tester_name: string;
        tester_contact: string | null;
        favorite_feature: string;
        most_wanted_feature: string;
        issues_encountered: string;
        additional_comments: string;
        created_at: Date;
      }>(
        `SELECT id, tester_name, tester_contact, favorite_feature, most_wanted_feature,
                issues_encountered, additional_comments, created_at
         FROM tester_feedback
         WHERE status = 'active'
         ORDER BY created_at DESC`
      );

      const groups = new Map<string, typeof activeRes.rows>();
      for (const r of activeRes.rows) {
        const key = `${r.tester_name.trim().toLowerCase()}|${(r.tester_contact ?? '').trim().toLowerCase()}`;
        const list = groups.get(key) ?? [];
        list.push(r);
        groups.set(key, list);
      }

      const idsToArchive: string[] = [];
      for (const list of groups.values()) {
        if (list.length <= 1) continue;
        // Keep the single entry with the richest text detail (tie-break: newest)
        const sorted = [...list].sort((a, b) => {
          const scoreA =
            a.favorite_feature.length +
            a.most_wanted_feature.length +
            a.issues_encountered.length +
            a.additional_comments.length;
          const scoreB =
            b.favorite_feature.length +
            b.most_wanted_feature.length +
            b.issues_encountered.length +
            b.additional_comments.length;
          if (scoreB !== scoreA) return scoreB - scoreA;
          return b.created_at.getTime() - a.created_at.getTime();
        });
        for (let i = 1; i < sorted.length; i++) {
          idsToArchive.push(sorted[i]!.id);
        }
      }

      if (idsToArchive.length === 0) return 0;

      const upd = await client.query(
        `UPDATE tester_feedback
         SET status = 'archived', archived_at = NOW(), archived_by = $2::uuid
         WHERE id = ANY($1::uuid[])`,
        [idsToArchive, req.authUser!.id]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'feedback.duplicates_archived', 'tester_feedback', 'batch', $3, $4::jsonb)`,
        [
          req.authUser!.id,
          req.authUser!.roles[0] ?? 'superadmin',
          req.correlationId,
          JSON.stringify({ archivedCount: upd.rowCount ?? 0, archivedIds: idsToArchive }),
        ]
      );

      return upd.rowCount ?? 0;
    });

    res.json({
      success: true,
      message:
        archivedCount > 0
          ? `Safely archived ${archivedCount} duplicate feedback submission(s) while keeping the most detailed review per tester.`
          : 'No active duplicate feedback submissions found.',
      data: { archivedCount },
    });
  } catch (err) {
    next(err);
  }
});
