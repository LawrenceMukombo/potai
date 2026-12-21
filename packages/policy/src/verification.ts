import type { RoleCode } from './rbac.js';
import { hasPermission } from './rbac.js';

export type AccountStatus = 'applicant' | 'active' | 'restricted' | 'suspended' | 'closed';

export type VerificationStatus =
  | 'draft'
  | 'phone_control_pending'
  | 'phone_control_verified'
  | 'identity_review'
  | 'verified_active'
  | 'rejected'
  | 'suspended'
  | 'reverification_required';

export type VerificationCheckType =
  | 'age_18_plus'
  | 'phone_control_otp'
  | 'sim_ownership_match'
  | 'identity_document'
  | 'liveness_or_supervised_review'
  | 'duplicate_identity_check'
  | 'payout_account_ownership';

export type VerificationCheckStatus =
  | 'pending'
  | 'in_progress'
  | 'passed'
  | 'failed'
  | 'expired'
  | 'waived_not_permitted';

export interface VerificationCheckSnapshot {
  checkType: VerificationCheckType;
  status: VerificationCheckStatus;
  expiresAt: Date | null;
}

export interface TradingEligibilityInput {
  action: 'buy' | 'sell' | 'message' | 'payout';
  accountStatus: AccountStatus;
  verificationStatus: VerificationStatus;
  roles: readonly RoleCode[];
  checks: readonly VerificationCheckSnapshot[];
  now?: Date;
}

export interface TradingEligibilityResult {
  allowed: boolean;
  reasons: string[];
  missingOrFailedChecks: VerificationCheckType[];
}

const REQUIRED_BUYER_CHECKS: readonly VerificationCheckType[] = [
  'age_18_plus',
  'phone_control_otp',
  'sim_ownership_match',
  'identity_document',
  'liveness_or_supervised_review',
  'duplicate_identity_check',
];

const REQUIRED_SELLER_CHECKS: readonly VerificationCheckType[] = [
  ...REQUIRED_BUYER_CHECKS,
  'payout_account_ownership',
];

/**
 * Fail-closed SecureTrade verification gate.
 * Partial verification (e.g., OTP-only or ID-only without SIM ownership) MUST ALWAYS fail closed.
 */
export function evaluateTradingEligibility(input: TradingEligibilityInput): TradingEligibilityResult {
  const now = input.now ?? new Date();
  const reasons: string[] = [];
  const missingOrFailedChecks: VerificationCheckType[] = [];

  if (input.accountStatus !== 'active') {
    reasons.push(`ACCOUNT_STATUS_${input.accountStatus.toUpperCase()}`);
  }

  if (input.verificationStatus !== 'verified_active') {
    reasons.push(`VERIFICATION_STATUS_${input.verificationStatus.toUpperCase()}`);
  }

  const requiredPermission =
    input.action === 'sell' || input.action === 'payout'
      ? 'trade:sell'
      : input.action === 'message'
        ? 'trade:message'
        : 'trade:buy';

  if (!hasPermission(input.roles, requiredPermission)) {
    reasons.push(`MISSING_ROLE_FOR_${input.action.toUpperCase()}`);
  }

  const requiredChecks =
    input.action === 'sell' || input.action === 'payout'
      ? REQUIRED_SELLER_CHECKS
      : REQUIRED_BUYER_CHECKS;

  const checkMap = new Map<VerificationCheckType, VerificationCheckSnapshot>();
  for (const check of input.checks) {
    checkMap.set(check.checkType, check);
  }

  for (const checkType of requiredChecks) {
    const check = checkMap.get(checkType);
    if (!check || check.status !== 'passed') {
      missingOrFailedChecks.push(checkType);
      reasons.push(`CHECK_NOT_PASSED_${checkType.toUpperCase()}`);
      continue;
    }
    if (check.expiresAt && check.expiresAt.getTime() <= now.getTime()) {
      missingOrFailedChecks.push(checkType);
      reasons.push(`CHECK_EXPIRED_${checkType.toUpperCase()}`);
    }
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    missingOrFailedChecks,
  };
}
