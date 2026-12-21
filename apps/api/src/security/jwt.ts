import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { RoleCode } from '@zambid/policy';
import { config } from '../config.js';

export interface AccessTokenPayload {
  sub: string;
  roles: RoleCode[];
  sid: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, config.jwtAccessSecret, {
    expiresIn: config.jwtAccessTtlSeconds,
    issuer: 'zambid-api',
    audience: 'zambid-web',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, config.jwtAccessSecret, {
    issuer: 'zambid-api',
    audience: 'zambid-web',
  });
  if (typeof decoded === 'string' || !decoded.sub || !Array.isArray(decoded.roles) || !decoded.sid) {
    throw new Error('INVALID_ACCESS_TOKEN');
  }
  return {
    sub: decoded.sub,
    roles: decoded.roles as RoleCode[],
    sid: String(decoded.sid),
  };
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
