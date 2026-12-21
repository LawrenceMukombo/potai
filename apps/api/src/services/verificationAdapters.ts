import crypto from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../middleware/errorHandler.js';

export function hashOtpCode(challengeSalt: string, code: string): string {
  return crypto
    .createHmac('sha256', config.jwtAccessSecret)
    .update(`${challengeSalt}:${code}`)
    .digest('hex');
}

export function generateSandboxOtp(): string {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

export interface MnoSimMatchResult {
  matched: boolean;
  providerRef: string;
  method: string;
  isSandbox: boolean;
  reason?: string;
}

const MNO_PREFIX_MAP: Record<'MTN' | 'AIRTEL' | 'ZAMTEL', readonly string[]> = {
  AIRTEL: ['+26097', '+26077', '+26057'],
  MTN: ['+26096', '+26076', '+26056'],
  ZAMTEL: ['+26095', '+26075', '+26055'],
};

function normaliseNameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * MNO SIM Ownership Verification Adapter.
 * Fails closed in production unless live MNO integration is explicitly enabled and authorised.
 */
export function evaluateMnoSimOwnership(params: {
  phoneE164: string;
  accountLegalName: string;
  declaredSubscriberName: string;
  mnoNetwork: 'MTN' | 'AIRTEL' | 'ZAMTEL';
}): MnoSimMatchResult {
  if (config.isProduction && !config.mnoSimMatchLive) {
    throw new AppError(
      503,
      'EXTERNAL_GATE_DISABLED',
      'Live MNO SIM-ownership verification is disabled pending written carrier integration approval.'
    );
  }

  const allowedPrefixes = MNO_PREFIX_MAP[params.mnoNetwork];
  const prefixMatches = allowedPrefixes.some((prefix) => params.phoneE164.startsWith(prefix));
  const providerRef = `SANDBOX-${params.mnoNetwork}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  if (!prefixMatches) {
    return {
      matched: false,
      providerRef,
      method: `sandbox_mno_${params.mnoNetwork.toLowerCase()}`,
      isSandbox: true,
      reason: `Phone prefix does not match selected Zambian carrier (${params.mnoNetwork}).`,
    };
  }

  const accountTokens = new Set(normaliseNameTokens(params.accountLegalName));
  const declaredTokens = normaliseNameTokens(params.declaredSubscriberName);
  const overlapCount = declaredTokens.filter((t) => accountTokens.has(t)).length;

  if (overlapCount < Math.min(2, accountTokens.size)) {
    return {
      matched: false,
      providerRef,
      method: `sandbox_mno_${params.mnoNetwork.toLowerCase()}`,
      isSandbox: true,
      reason: 'Declared SIM subscriber name does not match the registered legal name.',
    };
  }

  return {
    matched: true,
    providerRef,
    method: `sandbox_mno_${params.mnoNetwork.toLowerCase()}`,
    isSandbox: true,
  };
}
