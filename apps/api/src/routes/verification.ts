import crypto from 'node:crypto';
import { Router } from 'express';
import {
  canAccessVaultRecord,
  canAdjudicateAppeal,
  canReviewKycCase,
  evaluateTradingEligibility,
  hasPermission,
  type VerificationCheckSnapshot,
  type VerificationCheckStatus,
  type VerificationCheckType,
} from '@zambid/policy';
import {
  adjudicateAppealSchema,
  createOrganisationKybSchema,
  jitVaultAccessSchema,
  kycCaseDecisionSchema,
  requestOtpSchema,
  resolveRiskAlertSchema,
  simOwnershipMatchSchema,
  startVerificationCaseSchema,
  submitAppealSchema,
  submitCaseForReviewSchema,
  submitVaultDocumentSchema,
  verifyOtpSchema,
} from '@zambid/shared';
import { query, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticateRequired } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  maskDocumentNumber,
} from '../security/vaultCrypto.js';
import {
  evaluateMnoSimOwnership,
  generateSandboxOtp,
  hashOtpCode,
} from '../services/verificationAdapters.js';
import { sendOtpSms } from '../services/smsProvider.js';
import { createNotification } from '../services/notificationsService.js';

export const verificationRouter = Router();

function calculateAgeYears(dob: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

const DEFAULT_CHECK_TYPES: readonly VerificationCheckType[] = [
  'age_18_plus',
  'phone_control_otp',
  'sim_ownership_match',
  'identity_document',
  'liveness_or_supervised_review',
  'duplicate_identity_check',
  'payout_account_ownership',
];

async function getOrCreateLatestCase(userId: string, preferredCaseType?: string): Promise<string> {
  const existing = await query<{ id: string }>(
    `SELECT id FROM verification_cases WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
    [userId]
  );
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  return withTransaction(async (client) => {
    const profileRes = await client.query<{ date_of_birth: Date }>(
      `SELECT date_of_birth FROM user_profiles WHERE user_id = $1`,
      [userId]
    );
    const dob = profileRes.rows[0]?.date_of_birth;
    const isAdult = dob ? calculateAgeYears(new Date(dob)) >= 18 : false;

    const caseRes = await client.query<{ id: string }>(
      `INSERT INTO verification_cases (user_id, case_type, status, is_sandbox)
       VALUES ($1, $2, 'draft', $3)
       RETURNING id`,
      [userId, preferredCaseType ?? 'individual_kyc', config.sandboxMode]
    );
    const caseId = caseRes.rows[0]!.id;

    for (const checkType of DEFAULT_CHECK_TYPES) {
      const status: VerificationCheckStatus =
        checkType === 'age_18_plus' ? (isAdult ? 'passed' : 'failed') : 'pending';
      const method =
        checkType === 'age_18_plus' ? 'dob_policy_check' : 'not_started';
      await client.query(
        `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (case_id, check_type) DO NOTHING`,
        [caseId, checkType, status, method, config.sandboxMode, status === 'passed' ? new Date() : null]
      );
    }

    if (!isAdult) {
      await client.query(
        `INSERT INTO risk_alerts (user_id, case_id, alert_type, severity, status, details_json)
         VALUES ($1, $2, 'underage_applicant', 'critical', 'open', '{"reason":"Applicant under 18 years"}')`,
        [userId, caseId]
      );
    }

    return caseId;
  });
}

// ============================================================================
// Applicant / Self-Service SecureTrade Onboarding Endpoints
// ============================================================================

verificationRouter.get('/status', authenticateRequired, async (req, res, next) => {
  try {
    const user = req.authUser!;
    const caseRes = await query<{
      id: string;
      case_type: string;
      status: string;
      decision_reason: string | null;
      updated_at: Date;
    }>(
      `SELECT id, case_type, status, decision_reason, updated_at
       FROM verification_cases
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [user.id]
    );

    const activeCase = caseRes.rows[0] ?? null;

    const checksRes = await query<{
      check_type: VerificationCheckType;
      status: VerificationCheckStatus;
      method: string;
      is_sandbox: boolean;
      verified_at: Date | null;
      expires_at: Date | null;
      review_reason: string | null;
    }>(
      `SELECT vc.check_type, vc.status, vc.method, vc.is_sandbox, vc.verified_at, vc.expires_at, vc.review_reason
       FROM verification_checks vc
       INNER JOIN verification_cases c ON c.id = vc.case_id
       WHERE c.user_id = $1
       ORDER BY vc.check_type ASC`,
      [user.id]
    );

    const vaultDocsRes = await query<{
      id: string;
      document_type: string;
      document_number_masked: string | null;
      created_at: Date;
    }>(
      `SELECT id, document_type, document_number_masked, created_at
       FROM identity_vault_records
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );

    const appealsRes = await query<{
      id: string;
      case_id: string;
      status: string;
      appeal_reason: string;
      decision_reason: string | null;
      created_at: Date;
    }>(
      `SELECT id, case_id, status, appeal_reason, decision_reason, created_at
       FROM verification_appeals
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 5`,
      [user.id]
    );

    const orgsRes = await query<{
      id: string;
      legal_name: string;
      trading_name: string;
      business_type: string;
      kyb_status: string;
    }>(
      `SELECT id, legal_name, trading_name, business_type, kyb_status
       FROM organisations
       WHERE owner_user_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );

    const snapshots: VerificationCheckSnapshot[] = checksRes.rows.map((r) => ({
      checkType: r.check_type,
      status: r.status,
      expiresAt: r.expires_at,
    }));

    const buyerEligibility = evaluateTradingEligibility({
      action: 'buy',
      accountStatus: user.accountStatus,
      verificationStatus: user.verificationStatus,
      roles: user.roles,
      checks: snapshots,
    });

    const sellerEligibility = evaluateTradingEligibility({
      action: 'sell',
      accountStatus: user.accountStatus,
      verificationStatus: user.verificationStatus,
      roles: user.roles,
      checks: snapshots,
    });

    res.json({
      success: true,
      message: 'SecureTrade verification status retrieved.',
      correlationId: req.correlationId,
      data: {
        accountStatus: user.accountStatus,
        verificationStatus: user.verificationStatus,
        roles: user.roles,
        activeCase: activeCase
          ? {
              id: activeCase.id,
              caseType: activeCase.case_type,
              status: activeCase.status,
              decisionReason: activeCase.decision_reason,
              updatedAt: activeCase.updated_at,
            }
          : null,
        sandboxMode: config.sandboxMode,
        externalGates: {
          mnoSimMatchLive: config.mnoSimMatchLive,
          biometricLivenessLive: config.biometricLivenessLive,
          protectedPaymentLive: config.protectedPaymentLive,
        },
        tradingEligibility: {
          buy: buyerEligibility,
          sell: sellerEligibility,
        },
        checks: checksRes.rows.map((r) => ({
          checkType: r.check_type,
          status: r.status,
          method: r.method,
          isSandbox: r.is_sandbox,
          verifiedAt: r.verified_at,
          expiresAt: r.expires_at,
          reviewReason: r.review_reason,
        })),
        vaultDocuments: vaultDocsRes.rows.map((d) => ({
          id: d.id,
          documentType: d.document_type,
          documentNumberMasked: d.document_number_masked,
          createdAt: d.created_at,
        })),
        appeals: appealsRes.rows.map((a) => ({
          id: a.id,
          caseId: a.case_id,
          status: a.status,
          appealReason: a.appeal_reason,
          decisionReason: a.decision_reason,
          createdAt: a.created_at,
        })),
        organisations: orgsRes.rows.map((o) => ({
          id: o.id,
          legalName: o.legal_name,
          tradingName: o.trading_name,
          businessType: o.business_type,
          kybStatus: o.kyb_status,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/case/start', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = startVerificationCaseSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid verification case request.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const caseId = await getOrCreateLatestCase(user.id, parsed.data.caseType);

    if (parsed.data.caseType) {
      await query(
        `UPDATE verification_cases SET case_type = $1, updated_at = NOW() WHERE id = $2 AND status IN ('draft', 'phone_control_pending', 'phone_control_verified')`,
        [parsed.data.caseType, caseId]
      );
    }

    res.status(201).json({
      success: true,
      message: 'SecureTrade verification case initialised.',
      correlationId: req.correlationId,
      data: { caseId, caseType: parsed.data.caseType },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/otp/request', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = requestOtpSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid OTP request.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const caseId = parsed.data.caseId ?? (await getOrCreateLatestCase(user.id));

    const userRow = await query<{ phone_e164: string }>(
      `SELECT phone_e164 FROM users WHERE id = $1`,
      [user.id]
    );
    const phoneE164 = parsed.data.phone ?? userRow.rows[0]!.phone_e164;
    const otpCode = generateSandboxOtp();
    const challengeId = crypto.randomUUID();
    const codeHash = hashOtpCode(challengeId, otpCode);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const smsReceipt = await sendOtpSms({
      phoneE164,
      otpCode,
      purpose: 'verification',
    });

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO verification_challenges (id, case_id, user_id, channel, phone_e164, code_hash, expires_at, is_sandbox)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          challengeId,
          caseId,
          user.id,
          smsReceipt.deliveredLive ? 'sms_live' : 'sms_sandbox',
          phoneE164,
          codeHash,
          expiresAt,
          !smsReceipt.deliveredLive,
        ]
      );

      await client.query(
        `UPDATE verification_cases SET status = 'phone_control_pending', updated_at = NOW()
         WHERE id = $1 AND status = 'draft'`,
        [caseId]
      );
      await client.query(
        `UPDATE users SET verification_status = 'phone_control_pending', updated_at = NOW()
         WHERE id = $1 AND verification_status = 'draft'`,
        [user.id]
      );
      await client.query(
        `UPDATE verification_checks SET status = 'in_progress', method = 'sandbox_otp_issued', updated_at = NOW()
         WHERE case_id = $1 AND check_type = 'phone_control_otp' AND status <> 'passed'`,
        [caseId]
      );

      await createNotification(
        {
          userId: user.id,
          category: 'verification',
          title: 'Verification OTP Sent',
          body: `A 6-digit OTP was dispatched to ${smsReceipt.recipientMasked} via ${smsReceipt.provider}.`,
          linkHref: '/account/verification',
        },
        client
      );
    });

    res.status(201).json({
      success: true,
      message: smsReceipt.deliveredLive
        ? `OTP SMS sent live to ${smsReceipt.recipientMasked} via ${smsReceipt.provider}.`
        : `${smsReceipt.note} Recipient: ${smsReceipt.recipientMasked}.`,
      correlationId: req.correlationId,
      data: {
        challengeId,
        caseId,
        expiresAt,
        provider: smsReceipt.provider,
        deliveredLive: smsReceipt.deliveredLive,
        recipientMasked: smsReceipt.recipientMasked,
        isSandbox: !smsReceipt.deliveredLive,
        ...(config.sandboxMode && !smsReceipt.deliveredLive ? { sandboxOtpPreview: otpCode } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/otp/verify', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid OTP verification payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const challengeRes = await query<{
      id: string;
      case_id: string;
      user_id: string;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      expires_at: Date;
      consumed_at: Date | null;
    }>(
      `SELECT id, case_id, user_id, code_hash, attempts, max_attempts, expires_at, consumed_at
       FROM verification_challenges
       WHERE id = $1 AND user_id = $2`,
      [parsed.data.challengeId, user.id]
    );

    const challenge = challengeRes.rows[0];
    if (!challenge) {
      throw new AppError(404, 'CHALLENGE_NOT_FOUND', 'OTP challenge not found.');
    }
    if (challenge.consumed_at) {
      throw new AppError(400, 'CHALLENGE_CONSUMED', 'This OTP challenge has already been used.');
    }
    if (challenge.expires_at.getTime() <= Date.now()) {
      throw new AppError(400, 'CHALLENGE_EXPIRED', 'OTP challenge expired. Request a new code.');
    }
    if (challenge.attempts >= challenge.max_attempts) {
      throw new AppError(429, 'OTP_LOCKED', 'Maximum OTP attempts reached. Request a new code.');
    }

    const expectedHash = hashOtpCode(challenge.id, parsed.data.code);
    const valid = crypto.timingSafeEqual(
      Buffer.from(expectedHash, 'hex'),
      Buffer.from(challenge.code_hash, 'hex')
    );

    if (!valid) {
      const nextAttempts = challenge.attempts + 1;
      await query(`UPDATE verification_challenges SET attempts = $1 WHERE id = $2`, [
        nextAttempts,
        challenge.id,
      ]);
      if (nextAttempts >= challenge.max_attempts) {
        await query(
          `INSERT INTO risk_alerts (user_id, case_id, alert_type, severity, status, details_json)
           VALUES ($1, $2, 'otp_brute_force', 'medium', 'open', $3)`,
          [user.id, challenge.case_id, JSON.stringify({ challengeId: challenge.id, attempts: nextAttempts })]
        );
      }
      throw new AppError(400, 'INVALID_OTP', 'Incorrect OTP code.');
    }

    await withTransaction(async (client) => {
      await client.query(`UPDATE verification_challenges SET consumed_at = NOW() WHERE id = $1`, [
        challenge.id,
      ]);
      await client.query(
        `UPDATE verification_checks
         SET status = 'passed', method = 'sandbox_otp_verified', verified_at = NOW(), updated_at = NOW()
         WHERE case_id = $1 AND check_type = 'phone_control_otp'`,
        [challenge.case_id]
      );
      // Note: OTP alone NEVER grants verified_active — strictly phone_control_verified (fail-closed)
      await client.query(
        `UPDATE verification_cases SET status = 'phone_control_verified', updated_at = NOW()
         WHERE id = $1 AND status IN ('draft', 'phone_control_pending')`,
        [challenge.case_id]
      );
      await client.query(
        `UPDATE users SET verification_status = 'phone_control_verified', updated_at = NOW()
         WHERE id = $1 AND verification_status IN ('draft', 'phone_control_pending')`,
        [user.id]
      );
    });

    res.json({
      success: true,
      message:
        'Phone possession OTP verified. Trading remains locked until SIM ownership, identity, and supervised review pass.',
      correlationId: req.correlationId,
      data: {
        caseId: challenge.case_id,
        checkType: 'phone_control_otp',
        status: 'passed',
        verificationStatus: 'phone_control_verified',
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/sim-match', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = simOwnershipMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid MNO SIM ownership request.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const caseId = parsed.data.caseId ?? (await getOrCreateLatestCase(user.id));

    const profileRes = await query<{ phone_e164: string; legal_name: string }>(
      `SELECT u.phone_e164, p.legal_name
       FROM users u
       INNER JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = $1`,
      [user.id]
    );
    const profile = profileRes.rows[0]!;

    const matchResult = evaluateMnoSimOwnership({
      phoneE164: profile.phone_e164,
      accountLegalName: profile.legal_name,
      declaredSubscriberName: parsed.data.declaredSubscriberName,
      mnoNetwork: parsed.data.mnoNetwork,
    });

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE verification_checks
         SET status = $1,
             method = $2,
             provider_ref = $3,
             is_sandbox = $4,
             verified_at = $5,
             review_reason = $6,
             updated_at = NOW()
         WHERE case_id = $7 AND check_type = 'sim_ownership_match'`,
        [
          matchResult.matched ? 'passed' : 'failed',
          matchResult.method,
          matchResult.providerRef,
          matchResult.isSandbox,
          matchResult.matched ? new Date() : null,
          matchResult.reason ?? null,
          caseId,
        ]
      );

      if (!matchResult.matched) {
        await client.query(
          `INSERT INTO risk_alerts (user_id, case_id, alert_type, severity, status, details_json)
           VALUES ($1, $2, 'mno_name_mismatch', 'medium', 'open', $3)`,
          [
            user.id,
            caseId,
            JSON.stringify({
              mnoNetwork: parsed.data.mnoNetwork,
              reason: matchResult.reason,
              providerRef: matchResult.providerRef,
            }),
          ]
        );
      }
    });

    res.json({
      success: true,
      message: matchResult.matched
        ? 'Sandbox MNO SIM ownership match passed.'
        : 'MNO SIM ownership check did not match. Review reason and retry or escalate.',
      correlationId: req.correlationId,
      data: {
        caseId,
        checkType: 'sim_ownership_match',
        status: matchResult.matched ? 'passed' : 'failed',
        providerRef: matchResult.providerRef,
        isSandbox: matchResult.isSandbox,
        reason: matchResult.reason ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/vault/documents', authenticateRequired, async (req, res, next) => {
  try {
    if (config.isProduction && !config.biometricLivenessLive) {
      throw new AppError(
        503,
        'EXTERNAL_GATE_DISABLED',
        'Live identity document and biometric capture is disabled pending DPC legal basis and approval.'
      );
    }

    const parsed = submitVaultDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid identity vault submission.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const caseId = parsed.data.caseId ?? (await getOrCreateLatestCase(user.id));

    const encrypted = encryptVaultPayload(
      {
        documentType: parsed.data.documentType,
        documentNumber: parsed.data.documentNumber,
        issuingCountry: parsed.data.issuingCountry,
        holderLegalName: parsed.data.holderLegalName,
        syntheticPayloadNote: parsed.data.syntheticPayloadNote,
        submittedAtUtc: new Date().toISOString(),
        sandboxDataNotice: '[SYNTHETIC DEV DATA]',
      },
      `${parsed.data.documentType}:${parsed.data.documentNumber}`
    );

    const maskedNum = maskDocumentNumber(parsed.data.documentNumber);
    const retentionUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    const result = await withTransaction(async (client) => {
      const dupCheck = await client.query<{ user_id: string }>(
        `SELECT user_id FROM identity_vault_records
         WHERE sha256_fingerprint = $1 AND user_id <> $2
         LIMIT 1`,
        [encrypted.sha256Fingerprint, user.id]
      );
      const isDuplicate = dupCheck.rows.length > 0;

      const vaultRes = await client.query<{ id: string }>(
        `INSERT INTO identity_vault_records (
           case_id, user_id, organisation_id, document_type, document_number_masked,
           ciphertext_b64, iv_b64, auth_tag_b64, key_id, sha256_fingerprint,
           mime_type, size_bytes, retention_until, is_sandbox
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'application/json',$11,$12,$13)
         RETURNING id`,
        [
          caseId,
          user.id,
          parsed.data.organisationId ?? null,
          parsed.data.documentType,
          maskedNum,
          encrypted.ciphertextB64,
          encrypted.ivB64,
          encrypted.authTagB64,
          encrypted.keyId,
          encrypted.sha256Fingerprint,
          encrypted.sizeBytes,
          retentionUntil,
          config.sandboxMode,
        ]
      );

      if (['nrc_front', 'nrc_back', 'passport'].includes(parsed.data.documentType)) {
        await client.query(
          `UPDATE verification_checks
           SET status = 'in_progress', method = 'sandbox_vault_encrypted', updated_at = NOW()
           WHERE case_id = $1 AND check_type = 'identity_document' AND status <> 'passed'`,
          [caseId]
        );
      }

      if (parsed.data.documentType === 'selfie_supervised') {
        await client.query(
          `UPDATE verification_checks
           SET status = 'in_progress', method = 'sandbox_supervised_selfie', updated_at = NOW()
           WHERE case_id = $1 AND check_type = 'liveness_or_supervised_review' AND status <> 'passed'`,
          [caseId]
        );
      }

      if (parsed.data.documentType === 'payout_account_proof') {
        await client.query(
          `UPDATE verification_checks
           SET status = 'in_progress', method = 'sandbox_payout_proof', updated_at = NOW()
           WHERE case_id = $1 AND check_type = 'payout_account_ownership' AND status <> 'passed'`,
          [caseId]
        );
      }

      if (isDuplicate) {
        await client.query(
          `UPDATE verification_checks
           SET status = 'failed', method = 'sha256_fingerprint_check',
               review_reason = 'Duplicate identity fingerprint detected across another account.',
               updated_at = NOW()
           WHERE case_id = $1 AND check_type = 'duplicate_identity_check'`,
          [caseId]
        );
        await client.query(
          `INSERT INTO risk_alerts (user_id, case_id, alert_type, severity, status, details_json)
           VALUES ($1, $2, 'duplicate_identity_document', 'high', 'open', $3)`,
          [
            user.id,
            caseId,
            JSON.stringify({
              documentType: parsed.data.documentType,
              vaultRecordId: vaultRes.rows[0]!.id,
            }),
          ]
        );
      } else {
        await client.query(
          `UPDATE verification_checks
           SET status = 'passed', method = 'sha256_fingerprint_check', verified_at = NOW(), updated_at = NOW()
           WHERE case_id = $1 AND check_type = 'duplicate_identity_check' AND status = 'pending'`,
          [caseId]
        );
      }

      return { vaultRecordId: vaultRes.rows[0]!.id, isDuplicate };
    });

    res.status(201).json({
      success: true,
      message: result.isDuplicate
        ? 'Document encrypted in vault; duplicate identity risk alert raised for analyst review.'
        : 'Document encrypted (AES-256-GCM) and stored in isolated Identity Vault.',
      correlationId: req.correlationId,
      data: {
        vaultRecordId: result.vaultRecordId,
        caseId,
        documentType: parsed.data.documentType,
        documentNumberMasked: maskedNum,
        duplicateFlagged: result.isDuplicate,
        encryptedAtRest: true,
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/case/submit', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = submitCaseForReviewSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid submission payload.');
    }

    const user = req.authUser!;
    const caseId = parsed.data.caseId ?? (await getOrCreateLatestCase(user.id));

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE verification_cases SET status = 'identity_review', updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [caseId, user.id]
      );
      await client.query(
        `UPDATE users SET verification_status = 'identity_review', updated_at = NOW()
         WHERE id = $1`,
        [user.id]
      );
      await client.query(
        `INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload_json, idempotency_key)
         VALUES ('verification.case_submitted', 'verification_case', $1, $2::jsonb, $3)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [caseId, JSON.stringify({ caseId, userId: user.id }), `case_submitted:${caseId}:${Date.now()}`]
      );
    });

    res.json({
      success: true,
      message: 'Verification case submitted to the supervised KYC review queue.',
      correlationId: req.correlationId,
      data: { caseId, status: 'identity_review' },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/kyb/organisation', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = createOrganisationKybSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid KYB organisation details.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const districtRes = await query<{ id: string }>(
      `SELECT id FROM districts WHERE code = $1 AND is_active = TRUE`,
      [parsed.data.districtCode.toUpperCase()]
    );
    if (!districtRes.rows[0]) {
      throw new AppError(400, 'INVALID_DISTRICT', 'Selected district is not active.');
    }

    const org = await withTransaction(async (client) => {
      const orgRes = await client.query<{ id: string }>(
        `INSERT INTO organisations (
           owner_user_id, legal_name, trading_name, registration_number_masked,
           tax_number_masked, business_type, primary_district_id, kyb_status, is_sandbox
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'submitted',$8)
         RETURNING id`,
        [
          user.id,
          parsed.data.legalName,
          parsed.data.tradingName,
          maskDocumentNumber(parsed.data.registrationNumber),
          parsed.data.taxNumber ? maskDocumentNumber(parsed.data.taxNumber) : null,
          parsed.data.businessType,
          districtRes.rows[0]!.id,
          config.sandboxMode,
        ]
      );
      const orgId = orgRes.rows[0]!.id;

      await client.query(
        `INSERT INTO organisation_memberships (organisation_id, user_id, role_code, permissions_json, status, invited_by)
         VALUES ($1, $2, 'business_owner', '["org:manage","listings:manage","staff:invite"]'::jsonb, 'active', $2)
         ON CONFLICT (organisation_id, user_id) DO NOTHING`,
        [orgId, user.id]
      );

      return orgId;
    });

    res.status(201).json({
      success: true,
      message: 'Business KYB profile submitted for verification.',
      correlationId: req.correlationId,
      data: { organisationId: org, kybStatus: 'submitted' },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/appeals', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = submitAppealSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid verification appeal payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const user = req.authUser!;
    const caseRes = await query<{ id: string; status: string; reviewer_id: string | null }>(
      `SELECT id, status, reviewer_id FROM verification_cases WHERE id = $1 AND user_id = $2`,
      [parsed.data.caseId, user.id]
    );
    const vCase = caseRes.rows[0];
    if (!vCase) {
      throw new AppError(404, 'CASE_NOT_FOUND', 'Verification case not found.');
    }
    if (!['rejected', 'suspended', 'reverification_required'].includes(vCase.status)) {
      throw new AppError(
        400,
        'APPEAL_NOT_ELIGIBLE',
        'Appeals can only be submitted for rejected, suspended, or reverification-required cases.'
      );
    }

    const appealRes = await query<{ id: string }>(
      `INSERT INTO verification_appeals (case_id, user_id, original_reviewer_id, appeal_reason, status)
       VALUES ($1, $2, $3, $4, 'submitted')
       RETURNING id`,
      [vCase.id, user.id, vCase.reviewer_id, parsed.data.appealReason]
    );

    res.status(201).json({
      success: true,
      message: 'Verification appeal submitted to the independent appeals queue.',
      correlationId: req.correlationId,
      data: { appealId: appealRes.rows[0]!.id, status: 'submitted' },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Staff / Operations Endpoints (RBAC + Segregation of Duties Enforced)
// ============================================================================

verificationRouter.get('/review-queue', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (!hasPermission(actor.roles, 'kyc:review')) {
      throw new AppError(403, 'FORBIDDEN', 'KYC Reviewer role is required to view the review queue.');
    }

    const casesRes = await query<{
      id: string;
      user_id: string;
      case_type: string;
      status: string;
      legal_name: string;
      display_name: string;
      phone_e164: string;
      updated_at: Date;
    }>(
      `SELECT c.id, c.user_id, c.case_type, c.status, p.legal_name, p.display_name, u.phone_e164, c.updated_at
       FROM verification_cases c
       INNER JOIN users u ON u.id = c.user_id
       INNER JOIN user_profiles p ON p.user_id = u.id
       WHERE c.status IN ('identity_review', 'phone_control_verified', 'reverification_required')
       ORDER BY c.updated_at ASC
       LIMIT 50`
    );

    const caseIds = casesRes.rows.map((c) => c.id);
    const docsByCase = new Map<string, Array<{ id: string; documentType: string; documentNumberMasked: string | null }>>();

    if (caseIds.length > 0) {
      const docsRes = await query<{
        id: string;
        case_id: string;
        document_type: string;
        document_number_masked: string | null;
      }>(
        `SELECT id, case_id, document_type, document_number_masked
         FROM identity_vault_records
         WHERE case_id = ANY($1::uuid[])`,
        [caseIds]
      );
      for (const d of docsRes.rows) {
        const list = docsByCase.get(d.case_id) ?? [];
        list.push({ id: d.id, documentType: d.document_type, documentNumberMasked: d.document_number_masked });
        docsByCase.set(d.case_id, list);
      }
    }

    res.json({
      success: true,
      message: 'Supervised KYC review queue retrieved.',
      correlationId: req.correlationId,
      data: {
        items: casesRes.rows.map((c) => ({
          caseId: c.id,
          userId: c.user_id,
          caseType: c.case_type,
          status: c.status,
          legalName: c.legal_name,
          displayName: c.display_name,
          isSelf: c.user_id === actor.id,
          vaultRecords: docsByCase.get(c.id) ?? [],
          updatedAt: c.updated_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/vault/:recordId/jit-access', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = jitVaultAccessSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'A documented review reason is required for JIT vault access.', {
        issues: parsed.error.flatten(),
      });
    }

    const actor = req.authUser!;
    const recRes = await query<{
      id: string;
      case_id: string;
      user_id: string;
      document_type: string;
      ciphertext_b64: string;
      iv_b64: string;
      auth_tag_b64: string;
      is_sandbox: boolean;
    }>(
      `SELECT id, case_id, user_id, document_type, ciphertext_b64, iv_b64, auth_tag_b64, is_sandbox
       FROM identity_vault_records
       WHERE id = $1`,
      [req.params.recordId]
    );

    const record = recRes.rows[0];
    if (!record) {
      throw new AppError(404, 'VAULT_RECORD_NOT_FOUND', 'Vault record not found.');
    }

    const accessCheck = canAccessVaultRecord({
      actorUserId: actor.id,
      actorRoles: actor.roles,
      applicantUserId: record.user_id,
      reason: parsed.data.reason,
    });

    if (!accessCheck.allowed) {
      throw new AppError(
        403,
        accessCheck.reason ?? 'VAULT_ACCESS_DENIED',
        'Segregation-of-duties or RBAC policy denied Identity Vault access.'
      );
    }

    const decrypted = decryptVaultPayload({
      ciphertextB64: record.ciphertext_b64,
      ivB64: record.iv_b64,
      authTagB64: record.auth_tag_b64,
    });

    const actorRole = actor.roles.includes('kyc_reviewer')
      ? 'kyc_reviewer'
      : actor.roles[0] ?? 'unknown';

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO vault_access_logs (vault_record_id, case_id, actor_user_id, actor_role, access_reason, correlation_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [record.id, record.case_id, actor.id, actorRole, parsed.data.reason, req.correlationId]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, $2, 'vault.jit_accessed', 'identity_vault_record', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          actorRole,
          record.id,
          req.correlationId,
          JSON.stringify({ caseId: record.case_id, reason: parsed.data.reason }),
        ]
      );
    });

    res.json({
      success: true,
      message: 'JIT Identity Vault access granted and logged in the immutable audit trail.',
      correlationId: req.correlationId,
      data: {
        vaultRecordId: record.id,
        caseId: record.case_id,
        documentType: record.document_type,
        isSandbox: record.is_sandbox,
        decryptedPayload: decrypted,
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/cases/:caseId/decision', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = kycCaseDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid KYC review decision payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const actor = req.authUser!;
    const caseRes = await query<{ id: string; user_id: string; case_type: string; status: string }>(
      `SELECT id, user_id, case_type, status FROM verification_cases WHERE id = $1`,
      [req.params.caseId]
    );
    const vCase = caseRes.rows[0];
    if (!vCase) {
      throw new AppError(404, 'CASE_NOT_FOUND', 'Verification case not found.');
    }

    const sodCheck = canReviewKycCase({
      actorUserId: actor.id,
      actorRoles: actor.roles,
      applicantUserId: vCase.user_id,
    });
    if (!sodCheck.allowed) {
      throw new AppError(
        403,
        sodCheck.reason ?? 'FORBIDDEN',
        'Segregation of duties prohibits this KYC review action.'
      );
    }

    const nextStatus =
      parsed.data.decision === 'approve'
        ? 'verified_active'
        : parsed.data.decision === 'reject'
          ? 'rejected'
          : 'reverification_required';

    await withTransaction(async (client) => {
      if (parsed.data.decision === 'approve') {
        // Ensure mandatory pre-checks (age, OTP, SIM ownership, duplicate check) have passed before approval
        const checkRows = await client.query<{ check_type: VerificationCheckType; status: VerificationCheckStatus }>(
          `SELECT check_type, status FROM verification_checks WHERE case_id = $1`,
          [vCase.id]
        );
        const map = new Map(checkRows.rows.map((r) => [r.check_type, r.status]));
        const mustAlreadyPass: VerificationCheckType[] = [
          'age_18_plus',
          'phone_control_otp',
          'sim_ownership_match',
          'duplicate_identity_check',
        ];
        const failing = mustAlreadyPass.filter((ct) => map.get(ct) !== 'passed');
        if (failing.length > 0) {
          throw new AppError(
            409,
            'PREREQUISITE_CHECKS_INCOMPLETE',
            `Cannot approve case until prerequisite checks pass: ${failing.join(', ')}`,
            { failingChecks: failing }
          );
        }

        // Reviewer marks supervised identity, liveness/supervised review, and (if seller) payout ownership as passed
        const reviewerChecks: VerificationCheckType[] = parsed.data.grantSellerRole
          ? ['identity_document', 'liveness_or_supervised_review', 'payout_account_ownership']
          : ['identity_document', 'liveness_or_supervised_review'];

        for (const ct of reviewerChecks) {
          await client.query(
            `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at, review_reason)
             VALUES ($1, $2, 'passed', 'supervised_kyc_review', $3, NOW(), $4)
             ON CONFLICT (case_id, check_type) DO UPDATE
             SET status = 'passed', method = 'supervised_kyc_review', verified_at = NOW(), review_reason = $4, updated_at = NOW()`,
            [vCase.id, ct, config.sandboxMode, parsed.data.reason]
          );
        }

        const roleToGrant = parsed.data.grantSellerRole ? 'verified_individual_seller' : 'verified_buyer';
        await client.query(
          `INSERT INTO user_roles (user_id, role_code, granted_by)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, role_code) DO UPDATE SET revoked_at = NULL, granted_by = $3`,
          [vCase.user_id, roleToGrant, actor.id]
        );

        await client.query(
          `UPDATE users SET account_status = 'active', verification_status = 'verified_active', updated_at = NOW()
           WHERE id = $1`,
          [vCase.user_id]
        );
      } else {
        await client.query(
          `UPDATE users SET verification_status = $1, updated_at = NOW() WHERE id = $2`,
          [nextStatus, vCase.user_id]
        );
      }

      await client.query(
        `UPDATE verification_cases
         SET status = $1, reviewer_id = $2, decision_reason = $3, updated_at = NOW()
         WHERE id = $4`,
        [nextStatus, actor.id, parsed.data.reason, vCase.id]
      );

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'kyc_reviewer', $2, 'verification_case', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          `kyc.case_${parsed.data.decision}`,
          vCase.id,
          req.correlationId,
          JSON.stringify({
            applicantUserId: vCase.user_id,
            decision: parsed.data.decision,
            grantSellerRole: parsed.data.grantSellerRole,
            reason: parsed.data.reason,
          }),
        ]
      );

      await client.query(
        `INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload_json, idempotency_key)
         VALUES ($1, 'verification_case', $2::text, $3::jsonb, $4)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          `verification.case_${parsed.data.decision}`,
          vCase.id,
          JSON.stringify({ caseId: vCase.id, userId: vCase.user_id, nextStatus }),
          `case_${parsed.data.decision}:${vCase.id}:${Date.now()}`,
        ]
      );
    });

    res.json({
      success: true,
      message: `Verification case decision recorded: ${nextStatus}.`,
      correlationId: req.correlationId,
      data: { caseId: vCase.id, status: nextStatus },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.get('/appeals/queue', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (!hasPermission(actor.roles, 'dispute:appeal_adjudicate')) {
      throw new AppError(403, 'FORBIDDEN', 'Appeals Officer role is required.');
    }

    const appealsRes = await query<{
      id: string;
      case_id: string;
      user_id: string;
      original_reviewer_id: string | null;
      appeal_reason: string;
      status: string;
      legal_name: string;
      created_at: Date;
    }>(
      `SELECT a.id, a.case_id, a.user_id, a.original_reviewer_id, a.appeal_reason, a.status, p.legal_name, a.created_at
       FROM verification_appeals a
       INNER JOIN user_profiles p ON p.user_id = a.user_id
       WHERE a.status IN ('submitted', 'under_review')
       ORDER BY a.created_at ASC
       LIMIT 50`
    );

    res.json({
      success: true,
      message: 'Independent verification appeals queue retrieved.',
      correlationId: req.correlationId,
      data: {
        items: appealsRes.rows.map((a) => ({
          appealId: a.id,
          caseId: a.case_id,
          userId: a.user_id,
          applicantName: a.legal_name,
          originalReviewerId: a.original_reviewer_id,
          appealReason: a.appeal_reason,
          status: a.status,
          createdAt: a.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/appeals/:appealId/decision', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = adjudicateAppealSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid appeal adjudication payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const actor = req.authUser!;
    const appealRes = await query<{
      id: string;
      case_id: string;
      user_id: string;
      original_reviewer_id: string | null;
      status: string;
    }>(
      `SELECT id, case_id, user_id, original_reviewer_id, status
       FROM verification_appeals
       WHERE id = $1`,
      [req.params.appealId]
    );
    const appeal = appealRes.rows[0];
    if (!appeal) {
      throw new AppError(404, 'APPEAL_NOT_FOUND', 'Verification appeal not found.');
    }

    const indCheck = canAdjudicateAppeal({
      actorUserId: actor.id,
      actorRoles: actor.roles,
      applicantUserId: appeal.user_id,
      originalReviewerId: appeal.original_reviewer_id,
    });
    if (!indCheck.allowed) {
      throw new AppError(
        403,
        indCheck.reason ?? 'FORBIDDEN',
        'Independence rule prohibits adjudicating this verification appeal.'
      );
    }

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE verification_appeals
         SET status = $1, appeals_officer_id = $2, decision_reason = $3, decided_at = NOW(), updated_at = NOW()
         WHERE id = $4`,
        [parsed.data.decision, actor.id, parsed.data.reason, appeal.id]
      );

      if (parsed.data.decision === 'overturned') {
        await client.query(
          `UPDATE verification_cases SET status = 'identity_review', updated_at = NOW() WHERE id = $1`,
          [appeal.case_id]
        );
        await client.query(
          `UPDATE users SET verification_status = 'identity_review', updated_at = NOW() WHERE id = $1`,
          [appeal.user_id]
        );
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'appeals_officer', $2, 'verification_appeal', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          `kyc.appeal_${parsed.data.decision}`,
          appeal.id,
          req.correlationId,
          JSON.stringify({ caseId: appeal.case_id, reason: parsed.data.reason }),
        ]
      );
    });

    res.json({
      success: true,
      message: `Appeal adjudicated: ${parsed.data.decision}.`,
      correlationId: req.correlationId,
      data: { appealId: appeal.id, status: parsed.data.decision },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.get('/risk-alerts', authenticateRequired, async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (!hasPermission(actor.roles, 'risk:review')) {
      throw new AppError(403, 'FORBIDDEN', 'Risk Analyst role is required.');
    }

    const alertsRes = await query<{
      id: string;
      user_id: string;
      case_id: string | null;
      alert_type: string;
      severity: string;
      status: string;
      details_json: Record<string, unknown>;
      resolution_note: string | null;
      created_at: Date;
    }>(
      `SELECT id, user_id, case_id, alert_type, severity, status, details_json, resolution_note, created_at
       FROM risk_alerts
       ORDER BY created_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      message: 'Risk alerts retrieved.',
      correlationId: req.correlationId,
      data: {
        items: alertsRes.rows.map((a) => ({
          alertId: a.id,
          userId: a.user_id,
          caseId: a.case_id,
          alertType: a.alert_type,
          severity: a.severity,
          status: a.status,
          details: a.details_json,
          resolutionNote: a.resolution_note,
          createdAt: a.created_at,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationRouter.post('/risk-alerts/:alertId/resolve', authenticateRequired, async (req, res, next) => {
  try {
    const parsed = resolveRiskAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid risk alert resolution payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const actor = req.authUser!;
    if (!hasPermission(actor.roles, 'risk:review')) {
      throw new AppError(403, 'FORBIDDEN', 'Risk Analyst role is required.');
    }

    const alertRes = await query<{ id: string; user_id: string; case_id: string | null }>(
      `SELECT id, user_id, case_id FROM risk_alerts WHERE id = $1`,
      [req.params.alertId]
    );
    const alert = alertRes.rows[0];
    if (!alert) {
      throw new AppError(404, 'ALERT_NOT_FOUND', 'Risk alert not found.');
    }

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE risk_alerts
         SET status = $1, assigned_analyst_id = $2, resolution_note = $3, updated_at = NOW()
         WHERE id = $4`,
        [parsed.data.status, actor.id, parsed.data.resolutionNote, alert.id]
      );

      if (parsed.data.status === 'hold_placed') {
        await client.query(
          `UPDATE users SET account_status = 'restricted', verification_status = 'suspended', updated_at = NOW()
           WHERE id = $1`,
          [alert.user_id]
        );
        if (alert.case_id) {
          await client.query(
            `UPDATE verification_cases SET status = 'suspended', updated_at = NOW() WHERE id = $1`,
            [alert.case_id]
          );
        }
      }

      await client.query(
        `INSERT INTO audit_events (actor_user_id, actor_role, action, resource_type, resource_id, correlation_id, metadata_json)
         VALUES ($1, 'risk_analyst', $2, 'risk_alert', $3::text, $4, $5::jsonb)`,
        [
          actor.id,
          `risk.alert_${parsed.data.status}`,
          alert.id,
          req.correlationId,
          JSON.stringify({ userId: alert.user_id, note: parsed.data.resolutionNote }),
        ]
      );
    });

    res.json({
      success: true,
      message: `Risk alert updated to ${parsed.data.status}.`,
      correlationId: req.correlationId,
      data: { alertId: alert.id, status: parsed.data.status },
    });
  } catch (err) {
    next(err);
  }
});
