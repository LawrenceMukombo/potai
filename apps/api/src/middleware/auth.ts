import type { NextFunction, Request, Response } from 'express';
import {
  evaluateTradingEligibility,
  type AccountStatus,
  type RoleCode,
  type VerificationCheckSnapshot,
  type VerificationCheckType,
  type VerificationCheckStatus,
  type VerificationStatus,
} from '@zambid/policy';
import { query } from '../db.js';
import { verifyAccessToken } from '../security/jwt.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  roles: RoleCode[];
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export async function authenticateRequired(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = req.header('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = typeof req.cookies?.zambid_access === 'string' ? req.cookies.zambid_access : null;
    const token = bearerToken || cookieToken;

    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication is required to access this resource.');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
    }

    const sessionRes = await query<{ id: string; revoked_at: Date | null; expires_at: Date }>(
      `SELECT id, revoked_at, expires_at FROM auth_sessions WHERE id = $1 AND user_id = $2`,
      [payload.sid, payload.sub]
    );

    const session = sessionRes.rows[0];
    if (!session || session.revoked_at !== null || session.expires_at.getTime() <= Date.now()) {
      throw new AppError(401, 'SESSION_REVOKED', 'Your session is no longer active. Please sign in again.');
    }

    const userRes = await query<{
      id: string;
      account_status: AccountStatus;
      verification_status: VerificationStatus;
    }>(`SELECT id, account_status, verification_status FROM users WHERE id = $1`, [payload.sub]);

    const user = userRes.rows[0];
    if (!user) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Account not found.');
    }

    const rolesRes = await query<{ role_code: RoleCode }>(
      `SELECT role_code FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL`,
      [user.id]
    );

    req.authUser = {
      id: user.id,
      sessionId: session.id,
      accountStatus: user.account_status,
      verificationStatus: user.verification_status,
      roles: rolesRes.rows.map((r) => r.role_code),
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Fail-closed SecureTrade verification gate middleware.
 * Evaluates live DB account status, verification status, roles, and every independent verification check.
 */
export function requireVerifiedTrader(action: 'buy' | 'sell' | 'message' | 'payout') {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication is required.');
      }

      const checksRes = await query<{
        check_type: VerificationCheckType;
        status: VerificationCheckStatus;
        expires_at: Date | null;
      }>(
        `SELECT vc.check_type, vc.status, vc.expires_at
         FROM verification_checks vc
         INNER JOIN verification_cases c ON c.id = vc.case_id
         WHERE c.user_id = $1
         ORDER BY c.updated_at DESC`,
        [req.authUser.id]
      );

      const checks: VerificationCheckSnapshot[] = checksRes.rows.map((r) => ({
        checkType: r.check_type,
        status: r.status,
        expiresAt: r.expires_at,
      }));

      const evaluation = evaluateTradingEligibility({
        action,
        accountStatus: req.authUser.accountStatus,
        verificationStatus: req.authUser.verificationStatus,
        roles: req.authUser.roles,
        checks,
      });

      if (!evaluation.allowed) {
        throw new AppError(
          403,
          'VERIFICATION_REQUIRED',
          'SecureTrade verification is required before performing trading actions.',
          {
            action,
            verificationStatus: req.authUser.verificationStatus,
            reasons: evaluation.reasons,
            missingOrFailedChecks: evaluation.missingOrFailedChecks,
          }
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
