import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderFeeAllocation,
  canAccessVaultRecord,
  canAdjudicateAppeal,
  canApproveSettlement,
  canReviewKycCase,
  evaluateTradingEligibility,
  type VerificationCheckSnapshot,
} from './index.js';

const ALL_PASSED_BUYER_CHECKS: VerificationCheckSnapshot[] = [
  { checkType: 'age_18_plus', status: 'passed', expiresAt: null },
  { checkType: 'phone_control_otp', status: 'passed', expiresAt: null },
  { checkType: 'sim_ownership_match', status: 'passed', expiresAt: null },
  { checkType: 'identity_document', status: 'passed', expiresAt: null },
  { checkType: 'liveness_or_supervised_review', status: 'passed', expiresAt: null },
  { checkType: 'duplicate_identity_check', status: 'passed', expiresAt: null },
];

test('fees: K4,500 item + K50 delivery at 4% reconciles exactly in ngwee', () => {
  const result = calculateOrderFeeAllocation(450_000, 5_000);
  assert.equal(result.buyerTotalNgwee, 455_000);
  assert.equal(result.platformCommissionNgwee, 18_000);
  assert.equal(result.sellerProceedsNgwee, 432_000);
  assert.equal(result.deliveryAllocationNgwee, 5_000);
  assert.equal(
    result.platformCommissionNgwee + result.sellerProceedsNgwee + result.deliveryAllocationNgwee,
    result.buyerTotalNgwee
  );
});

test('verification: visitor and applicant cannot trade (fail closed)', () => {
  const visitorRes = evaluateTradingEligibility({
    action: 'buy',
    accountStatus: 'applicant',
    verificationStatus: 'draft',
    roles: ['visitor'],
    checks: [],
  });
  assert.equal(visitorRes.allowed, false);
  assert.ok(visitorRes.reasons.includes('ACCOUNT_STATUS_APPLICANT'));
  assert.ok(visitorRes.reasons.includes('VERIFICATION_STATUS_DRAFT'));
});

test('verification: OTP-only without SIM ownership fails closed', () => {
  const otpOnly = evaluateTradingEligibility({
    action: 'buy',
    accountStatus: 'active',
    verificationStatus: 'phone_control_verified',
    roles: ['verified_buyer'],
    checks: [
      { checkType: 'age_18_plus', status: 'passed', expiresAt: null },
      { checkType: 'phone_control_otp', status: 'passed', expiresAt: null },
      { checkType: 'sim_ownership_match', status: 'pending', expiresAt: null },
    ],
  });
  assert.equal(otpOnly.allowed, false);
  assert.ok(otpOnly.missingOrFailedChecks.includes('sim_ownership_match'));
});

test('verification: expired identity check revokes trading eligibility', () => {
  const past = new Date('2025-01-01T00:00:00Z');
  const expiredChecks = ALL_PASSED_BUYER_CHECKS.map((c) =>
    c.checkType === 'identity_document' ? { ...c, expiresAt: past } : c
  );
  const res = evaluateTradingEligibility({
    action: 'buy',
    accountStatus: 'active',
    verificationStatus: 'verified_active',
    roles: ['verified_buyer'],
    checks: expiredChecks,
    now: new Date('2026-12-20T12:00:00Z'),
  });
  assert.equal(res.allowed, false);
  assert.ok(res.reasons.includes('CHECK_EXPIRED_IDENTITY_DOCUMENT'));
});

test('verification: fully verified buyer can buy, but cannot sell without seller role & payout check', () => {
  const buyRes = evaluateTradingEligibility({
    action: 'buy',
    accountStatus: 'active',
    verificationStatus: 'verified_active',
    roles: ['verified_buyer'],
    checks: ALL_PASSED_BUYER_CHECKS,
  });
  assert.equal(buyRes.allowed, true);

  const sellRes = evaluateTradingEligibility({
    action: 'sell',
    accountStatus: 'active',
    verificationStatus: 'verified_active',
    roles: ['verified_buyer'],
    checks: ALL_PASSED_BUYER_CHECKS,
  });
  assert.equal(sellRes.allowed, false);
  assert.ok(sellRes.missingOrFailedChecks.includes('payout_account_ownership'));
});

test('rbac: segregation of duties blocks self-review and maker-checker violations', () => {
  assert.equal(
    canReviewKycCase({
      actorUserId: 'user-1',
      actorRoles: ['kyc_reviewer'],
      applicantUserId: 'user-1',
    }).allowed,
    false
  );
  assert.equal(
    canReviewKycCase({
      actorUserId: 'user-1',
      actorRoles: ['kyc_reviewer'],
      applicantUserId: 'user-2',
    }).allowed,
    true
  );
  assert.equal(
    canApproveSettlement({
      approverUserId: 'fin-1',
      approverRoles: ['settlement_approver'],
      proposerUserId: 'fin-1',
    }).allowed,
    false
  );
  assert.equal(
    canApproveSettlement({
      approverUserId: 'fin-2',
      approverRoles: ['settlement_approver'],
      proposerUserId: 'fin-1',
    }).allowed,
    true
  );
});

test('rbac: JIT vault access and independent appeal adjudication enforce segregation of duties', () => {
  assert.equal(
    canAccessVaultRecord({
      actorUserId: 'rev-1',
      actorRoles: ['kyc_reviewer'],
      applicantUserId: 'rev-1',
      reason: 'Attempting self vault inspection',
    }).allowed,
    false
  );
  assert.equal(
    canAccessVaultRecord({
      actorUserId: 'rev-1',
      actorRoles: ['kyc_reviewer'],
      applicantUserId: 'app-1',
      reason: 'short',
    }).allowed,
    false
  );
  assert.equal(
    canAccessVaultRecord({
      actorUserId: 'rev-1',
      actorRoles: ['kyc_reviewer'],
      applicantUserId: 'app-1',
      reason: 'Verify NRC name against MNO attestation',
    }).allowed,
    true
  );
  assert.equal(
    canAdjudicateAppeal({
      actorUserId: 'rev-1',
      actorRoles: ['appeals_officer'],
      applicantUserId: 'app-1',
      originalReviewerId: 'rev-1',
    }).allowed,
    false
  );
  assert.equal(
    canAdjudicateAppeal({
      actorUserId: 'app-officer-2',
      actorRoles: ['appeals_officer'],
      applicantUserId: 'app-1',
      originalReviewerId: 'rev-1',
    }).allowed,
    true
  );
});
