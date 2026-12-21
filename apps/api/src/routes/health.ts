import { Router } from 'express';
import { query } from '../db.js';
import { config } from '../config.js';

export const healthRouter = Router();

healthRouter.get('/', async (req, res, next) => {
  try {
    const dbCheck = await query<{ now: Date; postgis: string }>(
      `SELECT NOW() AS now, PostGIS_Version() AS postgis`
    );
    const row = dbCheck.rows[0];
    res.json({
      success: true,
      message: 'ZamBid API is healthy.',
      correlationId: req.correlationId,
      data: {
        status: 'ok',
        timestampUtc: row?.now,
        displayTimezone: 'Africa/Lusaka',
        currency: 'ZMW',
        postgisVersion: row?.postgis,
        sandboxMode: config.sandboxMode,
        externalGates: {
          protectedPaymentLive: config.protectedPaymentLive,
          biometricLivenessLive: config.biometricLivenessLive,
          mnoSimMatchLive: config.mnoSimMatchLive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});
