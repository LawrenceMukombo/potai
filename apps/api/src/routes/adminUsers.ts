import crypto from 'node:crypto';
import { Router } from 'express';
import {
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  maskPhoneForDisplay,
} from '@zambid/shared';
import { hasPermission } from '@zambid/policy';
import { query, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSandboxOtp, hashOtpCode } from '../services/verificationAdapters.js';

export const adminUsersRouter = Router();

function requireUserAdmin(roles: readonly string[]) {
  if (!hasPermission(roles as never, 'config:manage') && !roles.includes('superadmin')) {
    throw new AppError(403, 'FORBIDDEN', 'Administrator privileges are required to manage users.');
  }
}

adminUsersRouter.get('/', authenticateRequired, async (req, res, next) => {
  try {
    requireUserAdmin(req.authUser!.roles);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const usersRes = await query<{
      id: string;
      email: string | null;
      phone_e164: string;
      account_status: string;
      verification_status: string;
      created_at: Date;
      legal_name: string | null;
      display_name: string | null;
      district_name: string | null;
      roles: string[];
    }>(
      `SELECT u.id, u.email, u.phone_e164, u.account_status, u.verification_status, u.created_at,
              p.legal_name, p.display_name, d.name AS district_name,
              COALESCE(ARRAY_AGG(ur.role_code) FILTER (WHERE ur.revoked_at IS NULL AND ur.role_code IS NOT NULL), '{}') AS roles
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN districts d ON d.id = p.district_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       WHERE ($1 = '' OR u.email ILIKE $2 OR u.phone_e164 ILIKE $2 OR p.legal_name ILIKE $2 OR p.display_name ILIKE $2)
       GROUP BY u.id, p.legal_name, p.display_name, d.name
       ORDER BY u.created_at DESC
       LIMIT 100`,
      [q, `%${q}%`]
    );

    res.json({
      success: true,
      message: 'Users retrieved.',
      correlationId: req.correlationId,
      data: {
        users: usersRes.rows.map((u) => ({
          id: u.id,
          email: u.email,
          phoneMasked: maskPhoneForDisplay(u.phone_e164),
          legalName: u.legal_name ?? '—',
          displayName: u.display_name ?? '—',
          districtName: u.district_name ?? '—',
          accountStatus: u.account_status,
          verificationStatus: u.verification_status,
          roles: u.roles,
          createdAt: u.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.patch('/:id/status', authenticateRequired, async (req, res, next) => {
  try {
    requireUserAdmin(req.authUser!.roles);
    const input = adminUpdateUserStatusSchema.parse(req.body);
    const targetId = String(req.params.id);

    if (targetId === req.authUser!.id && input.accountStatus !== 'active') {
      throw new AppError(400, 'SELF_LOCKOUT_PREVENTED', 'You cannot suspend or restrict your own admin account.');
    }

    await withTransaction(async (client) => {
      const upd = await client.query<{ id: string }>(
        `UPDATE users SET account_status = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING id`,
        [input.accountStatus, targetId]
      );
      if (!upd.rows[0]) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      }

      if (input.accountStatus === 'suspended' || input.accountStatus === 'restricted') {
        await client.query(
          `UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1::uuid AND revoked_at IS NULL`,
          [targetId]
        );
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'superadmin', 'admin.user_status_updated', 'user', $2::text, $3, $4::jsonb)`,
        [req.authUser!.id, targetId, req.correlationId, JSON.stringify(input)]
      );
    });

    res.json({
      success: true,
      message: 'User account status updated.',
      correlationId: req.correlationId,
      data: { userId: targetId, accountStatus: input.accountStatus },
    });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.post('/:id/roles', authenticateRequired, async (req, res, next) => {
  try {
    requireUserAdmin(req.authUser!.roles);
    const input = adminUpdateUserRoleSchema.parse(req.body);
    const targetId = String(req.params.id);

    if (targetId === req.authUser!.id && input.roleCode === 'superadmin' && input.action === 'revoke') {
      throw new AppError(400, 'SELF_LOCKOUT_PREVENTED', 'You cannot revoke your own Super Administrator role.');
    }

    await withTransaction(async (client) => {
      const roleExists = await client.query<{ code: string }>(`SELECT code FROM roles WHERE code = $1`, [
        input.roleCode,
      ]);
      if (!roleExists.rows[0]) {
        throw new AppError(400, 'INVALID_ROLE', 'Requested role does not exist.');
      }

      if (input.action === 'grant') {
        await client.query(
          `INSERT INTO user_roles (user_id, role_code, granted_by)
           VALUES ($1::uuid, $2, $3)
           ON CONFLICT (user_id, role_code) DO UPDATE SET revoked_at = NULL, granted_by = $3`,
          [targetId, input.roleCode, req.authUser!.id]
        );
      } else {
        await client.query(
          `UPDATE user_roles SET revoked_at = NOW() WHERE user_id = $1::uuid AND role_code = $2`,
          [targetId, input.roleCode]
        );
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'superadmin', $2, 'user', $3::text, $4, $5::jsonb)`,
        [
          req.authUser!.id,
          `admin.role_${input.action}ed`,
          targetId,
          req.correlationId,
          JSON.stringify(input),
        ]
      );
    });

    res.json({
      success: true,
      message: `Role ${input.action === 'grant' ? 'granted' : 'revoked'} successfully.`,
      correlationId: req.correlationId,
      data: { userId: targetId, roleCode: input.roleCode, action: input.action },
    });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.post('/:id/trigger-password-reset', authenticateRequired, async (req, res, next) => {
  try {
    requireUserAdmin(req.authUser!.roles);
    const targetId = String(req.params.id);

    const userRes = await query<{ id: string; email: string | null; phone_e164: string }>(
      `SELECT id, email, phone_e164 FROM users WHERE id = $1::uuid`,
      [targetId]
    );
    const target = userRes.rows[0];
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const tokenId = crypto.randomUUID();
    const resetCode = generateSandboxOtp();
    const codeHash = hashOtpCode(tokenId, resetCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE password_reset_tokens SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL`,
        [target.id]
      );
      await client.query(
        `INSERT INTO password_reset_tokens (id, user_id, code_hash, channel, expires_at, requested_by)
         VALUES ($1, $2, $3, 'admin_initiated', $4, $5)`,
        [tokenId, target.id, codeHash, expiresAt, req.authUser!.id]
      );
      await client.query(
        `UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [target.id]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'superadmin', 'admin.password_reset_triggered', 'user', $2::text, $3, '{}'::jsonb)`,
        [req.authUser!.id, target.id, req.correlationId]
      );
    });

    res.status(201).json({
      success: true,
      message: 'Password reset code issued and existing user sessions revoked.',
      correlationId: req.correlationId,
      data: {
        userId: target.id,
        expiresAt,
        ...(config.sandboxMode ? { devResetCodePreview: resetCode } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});
