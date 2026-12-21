import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  maskPhoneForDisplay,
  normaliseZambianPhone,
  registerApplicantSchema,
  resetPasswordSchema,
} from '@zambid/shared';
import type { RoleCode } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { config } from '../config.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from '../security/jwt.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSandboxOtp, hashOtpCode } from '../services/verificationAdapters.js';
import { sendOtpSms } from '../services/smsProvider.js';
import { createNotification } from '../services/notificationsService.js';

export const authRouter = Router();

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie('zambid_access', accessToken, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge: config.jwtAccessTtlSeconds * 1000,
    path: '/',
  });
  res.cookie('zambid_refresh', refreshToken, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge: config.jwtRefreshTtlSeconds * 1000,
    path: '/api/v1/auth',
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie('zambid_access', { path: '/' });
  res.clearCookie('zambid_refresh', { path: '/api/v1/auth' });
}

function isAtLeast18(dobIso: string): boolean {
  const dob = new Date(`${dobIso}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 18;
}

authRouter.post('/register', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = registerApplicantSchema.parse(req.body);

    if (!isAtLeast18(input.dateOfBirth)) {
      throw new AppError(400, 'AGE_REQUIREMENT_NOT_MET', 'You must be at least 18 years old to register on ZamBid.');
    }

    const emailValue = input.email ? input.email.toLowerCase() : null;
    const existing = await query<{ id: string }>(
      `SELECT id FROM users WHERE phone_e164 = $1 OR ($2::text IS NOT NULL AND LOWER(email) = $2)`,
      [input.phone, emailValue]
    );
    if (existing.rows.length > 0) {
      throw new AppError(
        409,
        'ACCOUNT_ALREADY_EXISTS',
        'An account with these contact details cannot be registered. Try signing in or contact support.'
      );
    }

    const distRes = await query<{ id: string }>(
      `SELECT id FROM districts WHERE code = $1`,
      [input.districtCode.toUpperCase()]
    );
    const district = distRes.rows[0];
    if (!district) {
      throw new AppError(400, 'INVALID_DISTRICT', 'Selected district was not recognised.');
    }

    const passwordHash = await hashPassword(input.password);
    const refreshToken = generateRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + config.jwtRefreshTtlSeconds * 1000);

    const created = await withTransaction(async (client) => {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
         VALUES ($1, $2, $3, 'applicant', 'draft', $4)
         RETURNING id`,
        [emailValue, input.phone, passwordHash, config.sandboxMode]
      );
      const userId = userRes.rows[0]!.id;

      await client.query(
        `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
         VALUES ($1, $2, $3, $4::date, $5)`,
        [userId, input.legalName, input.displayName, input.dateOfBirth, district.id]
      );

      await client.query(
        `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'applicant')`,
        [userId]
      );

      const caseRes = await client.query<{ id: string }>(
        `INSERT INTO verification_cases (user_id, case_type, status, policy_version, is_sandbox)
         VALUES ($1, 'individual_kyc', 'draft', 'v1.0-proposed', $2)
         RETURNING id`,
        [userId, config.sandboxMode]
      );
      const caseId = caseRes.rows[0]!.id;

      const checks: Array<{ type: string; status: string; method: string }> = [
        { type: 'age_18_plus', status: 'passed', method: 'dob_declaration_pending_id_corroboration' },
        { type: 'phone_control_otp', status: 'pending', method: 'not_started' },
        { type: 'sim_ownership_match', status: 'pending', method: 'not_started' },
        { type: 'identity_document', status: 'pending', method: 'not_started' },
        { type: 'liveness_or_supervised_review', status: 'pending', method: 'not_started' },
        { type: 'duplicate_identity_check', status: 'pending', method: 'not_started' },
      ];

      for (const c of checks) {
        await client.query(
          `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [caseId, c.type, c.status, c.method, config.sandboxMode, c.status === 'passed' ? new Date() : null]
        );
      }

      await client.query(
        `INSERT INTO consent_records (user_id, consent_type, policy_version, ip_prefix)
         VALUES ($1, 'terms_and_privacy_v1', 'v1.0-proposed', $2)`,
        [userId, (req.ip ?? 'unknown').slice(0, 32)]
      );

      const sessionRes = await client.query<{ id: string }>(
        `INSERT INTO auth_sessions (user_id, refresh_token_hash, user_agent, ip_prefix, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [userId, refreshHash, (req.header('user-agent') ?? '').slice(0, 280), (req.ip ?? '').slice(0, 32), expiresAt]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1::uuid, 'applicant', 'account.registered', 'user', $1::text, $2, $3::jsonb)`,
        [userId, req.correlationId, JSON.stringify({ districtCode: input.districtCode.toUpperCase() })]
      );

      return { userId, sessionId: sessionRes.rows[0]!.id };
    });

    const roles: RoleCode[] = ['applicant'];
    const accessToken = signAccessToken({ sub: created.userId, roles, sid: created.sessionId });
    setAuthCookies(res, accessToken, refreshToken);

    res.status(201).json({
      success: true,
      message: 'Applicant account created. Trading remains locked until SecureTrade verification is completed.',
      correlationId: req.correlationId,
      data: {
        accessToken,
        user: {
          id: created.userId,
          displayName: input.displayName,
          phoneMasked: maskPhoneForDisplay(input.phone),
          accountStatus: 'applicant',
          verificationStatus: 'draft',
          roles,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = loginSchema.parse(req.body);
    const normalisedPhone = normaliseZambianPhone(input.identifier);
    const loweredEmail = input.identifier.toLowerCase();

    const userRes = await query<{
      id: string;
      phone_e164: string;
      password_hash: string;
      account_status: string;
      verification_status: string;
      display_name: string;
    }>(
      `SELECT u.id, u.phone_e164, u.password_hash, u.account_status, u.verification_status, up.display_name
       FROM users u
       INNER JOIN user_profiles up ON up.user_id = u.id
       WHERE u.phone_e164 = $1 OR LOWER(u.email) = $2
       LIMIT 1`,
      [normalisedPhone, loweredEmail]
    );

    const user = userRes.rows[0];
    if (!user || !(await verifyPassword(input.password, user.password_hash))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid phone/email or password.');
    }

    if (user.account_status === 'suspended' || user.account_status === 'closed') {
      throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'This account cannot sign in. Please contact ZamBid support.');
    }

    const rolesRes = await query<{ role_code: RoleCode }>(
      `SELECT role_code FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL`,
      [user.id]
    );
    const roles = rolesRes.rows.map((r) => r.role_code);

    const refreshToken = generateRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + config.jwtRefreshTtlSeconds * 1000);

    const sessionRes = await query<{ id: string }>(
      `INSERT INTO auth_sessions (user_id, refresh_token_hash, user_agent, ip_prefix, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [user.id, refreshHash, (req.header('user-agent') ?? '').slice(0, 280), (req.ip ?? '').slice(0, 32), expiresAt]
    );

    const accessToken = signAccessToken({ sub: user.id, roles, sid: sessionRes.rows[0]!.id });
    setAuthCookies(res, accessToken, refreshToken);

    res.json({
      success: true,
      message: 'Signed in successfully.',
      correlationId: req.correlationId,
      data: {
        accessToken,
        user: {
          id: user.id,
          displayName: user.display_name,
          phoneMasked: maskPhoneForDisplay(user.phone_e164),
          accountStatus: user.account_status,
          verificationStatus: user.verification_status,
          roles,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const incomingToken =
      (typeof req.cookies?.zambid_refresh === 'string' && req.cookies.zambid_refresh) ||
      (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) ||
      null;

    if (!incomingToken) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh token is required.');
    }

    const hash = hashRefreshToken(incomingToken);
    const sessionRes = await query<{
      id: string;
      user_id: string;
      revoked_at: Date | null;
      expires_at: Date;
    }>(`SELECT id, user_id, revoked_at, expires_at FROM auth_sessions WHERE refresh_token_hash = $1`, [hash]);

    const oldSession = sessionRes.rows[0];
    if (!oldSession || oldSession.revoked_at !== null || oldSession.expires_at.getTime() <= Date.now()) {
      clearAuthCookies(res);
      throw new AppError(401, 'REFRESH_TOKEN_INVALID', 'Session expired or revoked. Please sign in again.');
    }

    const rolesRes = await query<{ role_code: RoleCode }>(
      `SELECT role_code FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL`,
      [oldSession.user_id]
    );
    const roles = rolesRes.rows.map((r) => r.role_code);

    const nextRefreshToken = generateRefreshToken();
    const nextRefreshHash = hashRefreshToken(nextRefreshToken);
    const nextExpiresAt = new Date(Date.now() + config.jwtRefreshTtlSeconds * 1000);

    const newSessionId = await withTransaction(async (client) => {
      await client.query(`UPDATE auth_sessions SET revoked_at = NOW() WHERE id = $1`, [oldSession.id]);
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO auth_sessions (user_id, refresh_token_hash, user_agent, ip_prefix, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          oldSession.user_id,
          nextRefreshHash,
          (req.header('user-agent') ?? '').slice(0, 280),
          (req.ip ?? '').slice(0, 32),
          nextExpiresAt,
        ]
      );
      return inserted.rows[0]!.id;
    });

    const accessToken = signAccessToken({ sub: oldSession.user_id, roles, sid: newSessionId });
    setAuthCookies(res, accessToken, nextRefreshToken);

    res.json({
      success: true,
      message: 'Session refreshed.',
      correlationId: req.correlationId,
      data: { accessToken },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticateRequired, async (req, res, next) => {
  try {
    await query(`UPDATE auth_sessions SET revoked_at = NOW() WHERE id = $1`, [req.authUser!.sessionId]);
    clearAuthCookies(res);
    res.json({
      success: true,
      message: 'Signed out successfully.',
      correlationId: req.correlationId,
      data: { loggedOut: true },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticateRequired, async (req, res, next) => {
  try {
    const userRes = await query<{
      id: string;
      phone_e164: string;
      email: string | null;
      account_status: string;
      verification_status: string;
      is_synthetic: boolean;
      display_name: string;
      district_code: string | null;
      district_name: string | null;
    }>(
      `SELECT u.id, u.phone_e164, u.email, u.account_status, u.verification_status, u.is_synthetic,
              up.display_name, d.code AS district_code, d.name AS district_name
       FROM users u
       INNER JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN districts d ON d.id = up.district_id
       WHERE u.id = $1`,
      [req.authUser!.id]
    );

    const row = userRes.rows[0];
    if (!row) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }

    res.json({
      success: true,
      message: 'Authenticated profile retrieved.',
      correlationId: req.correlationId,
      data: {
        id: row.id,
        displayName: row.display_name,
        phoneMasked: maskPhoneForDisplay(row.phone_e164),
        email: row.email,
        accountStatus: row.account_status,
        verificationStatus: row.verification_status,
        isSynthetic: row.is_synthetic,
        roles: req.authUser!.roles,
        district: row.district_code ? { code: row.district_code, name: row.district_name } : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Secure Password Reset (Forgot Password & Post-Verification) + Change Password
// ============================================================================

async function lookupUserByIdentifier(
  identifier: string
): Promise<{ id: string; phone_e164: string; verification_status: string } | null> {
  const isEmail = identifier.includes('@');
  const normalised = isEmail ? identifier.toLowerCase() : normaliseZambianPhone(identifier);
  const res = await query<{ id: string; phone_e164: string; verification_status: string }>(
    isEmail
      ? `SELECT id, phone_e164, verification_status FROM users WHERE LOWER(email) = $1 LIMIT 1`
      : `SELECT id, phone_e164, verification_status FROM users WHERE phone_e164 = $1 LIMIT 1`,
    [normalised]
  );
  return res.rows[0] ?? null;
}

authRouter.post('/forgot-password', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = forgotPasswordSchema.parse(req.body);
    const user = await lookupUserByIdentifier(input.identifier);

    // Anti-enumeration: always return 200 with generic message even if account is not found
    if (!user) {
      res.json({
        success: true,
        message: 'If an account matches those details, a 6-digit password reset code has been issued.',
        correlationId: req.correlationId,
        data: { expiresInMinutes: 15 },
      });
      return;
    }

    const tokenId = crypto.randomUUID();
    const resetCode = generateSandboxOtp();
    const codeHash = hashOtpCode(tokenId, resetCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const smsReceipt = await sendOtpSms({
      phoneE164: user.phone_e164,
      otpCode: resetCode,
      purpose: 'password_reset',
    });

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE password_reset_tokens SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL`,
        [user.id]
      );
      await client.query(
        `INSERT INTO password_reset_tokens (id, user_id, code_hash, channel, expires_at, requested_by)
         VALUES ($1, $2, $3, $4, $5, $2)`,
        [
          tokenId,
          user.id,
          codeHash,
          user.verification_status === 'verified_active' ? 'verified_account' : 'forgot_password',
          expiresAt,
        ]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1::uuid, 'applicant', 'account.password_reset_requested', 'user', $1::text, $2, '{}'::jsonb)`,
        [user.id, req.correlationId]
      );
      await createNotification(
        {
          userId: user.id,
          category: 'security',
          title: 'Password Reset Requested',
          body: `A 6-digit reset code was sent to ${smsReceipt.recipientMasked}.`,
          linkHref: '/forgot-password',
        },
        client
      );
    });

    res.json({
      success: true,
      message: 'If an account matches those details, a 6-digit password reset code has been issued.',
      correlationId: req.correlationId,
      data: {
        expiresAt,
        expiresInMinutes: 15,
        provider: smsReceipt.provider,
        ...(config.sandboxMode && !smsReceipt.deliveredLive ? { devResetCodePreview: resetCode } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = resetPasswordSchema.parse(req.body);
    const user = await lookupUserByIdentifier(input.identifier);
    if (!user) {
      throw new AppError(400, 'INVALID_RESET_CODE', 'Invalid or expired password reset code.');
    }

    const tokenRes = await query<{
      id: string;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      expires_at: Date;
    }>(
      `SELECT id, code_hash, attempts, max_attempts, expires_at
       FROM password_reset_tokens
       WHERE user_id = $1 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.id]
    );

    const token = tokenRes.rows[0];
    if (!token || token.expires_at.getTime() <= Date.now()) {
      throw new AppError(400, 'RESET_CODE_EXPIRED', 'Password reset code has expired. Please request a new one.');
    }
    if (token.attempts >= token.max_attempts) {
      throw new AppError(429, 'RESET_CODE_LOCKED', 'Maximum attempts reached. Request a new password reset code.');
    }

    const expectedHash = hashOtpCode(token.id, input.code);
    const valid = crypto.timingSafeEqual(
      Buffer.from(expectedHash, 'hex'),
      Buffer.from(token.code_hash, 'hex')
    );

    if (!valid) {
      await query(`UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE id = $1`, [token.id]);
      throw new AppError(400, 'INVALID_RESET_CODE', 'Incorrect password reset code.');
    }

    const newHash = await hashPassword(input.newPassword);
    await withTransaction(async (client) => {
      await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
        newHash,
        user.id,
      ]);
      await client.query(`UPDATE password_reset_tokens SET consumed_at = NOW() WHERE id = $1`, [token.id]);
      // Revoke all active sessions after password reset
      await client.query(
        `UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1::uuid, 'applicant', 'account.password_reset_completed', 'user', $1::text, $2, '{}'::jsonb)`,
        [user.id, req.correlationId]
      );
    });

    clearAuthCookies(res);
    res.json({
      success: true,
      message: 'Password reset successfully. Please sign in with your new password.',
      correlationId: req.correlationId,
      data: { reset: true },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/change-password', authenticateRequired, async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const input = changePasswordSchema.parse(req.body);
    const userId = req.authUser!.id;

    const userRes = await query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE id = $1`,
      [userId]
    );
    const currentHash = userRes.rows[0]?.password_hash;
    if (!currentHash || !(await verifyPassword(input.currentPassword, currentHash))) {
      throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
    }

    const newHash = await hashPassword(input.newPassword);
    await withTransaction(async (client) => {
      await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
        newHash,
        userId,
      ]);
      // Revoke all OTHER active sessions, keeping current session alive
      await client.query(
        `UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [userId, req.authUser!.sessionId]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1::uuid, $2, 'account.password_changed', 'user', $1::text, $3, '{}'::jsonb)`,
        [userId, req.authUser!.roles[0] ?? 'applicant', req.correlationId]
      );
    });

    res.json({
      success: true,
      message: 'Your password has been updated and other sessions were signed out.',
      correlationId: req.correlationId,
      data: { changed: true },
    });
  } catch (err) {
    next(err);
  }
});
