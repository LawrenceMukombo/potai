import { Router } from 'express';
import { z } from 'zod';
import { hasPermission } from '@zambid/policy';
import { query } from '../db.js';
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

// Public: submit tester feedback & ratings (works for both guests and signed-in users)
feedbackRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid feedback submission.');
    }

    const input = parsed.data;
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
         additional_comments, app_version
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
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

// Public: summary statistics & recent public tester reviews (never exposes private contact info)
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
       FROM tester_feedback`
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

// Admin: full feedback list including issues & optional tester contact
feedbackRouter.get('/admin', authenticateRequired, async (req, res, next) => {
  try {
    const roles = req.authUser!.roles;
    if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin')) {
      throw new AppError(403, 'FORBIDDEN', 'Administrator privileges required to view full tester feedback.');
    }

    const rowsRes = await query(
      `SELECT * FROM tester_feedback ORDER BY created_at DESC LIMIT 200`
    );

    res.json({
      success: true,
      message: 'All tester feedback entries retrieved.',
      data: { feedback: rowsRes.rows },
    });
  } catch (err) {
    next(err);
  }
});
