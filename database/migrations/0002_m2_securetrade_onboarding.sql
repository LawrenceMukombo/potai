-- ZamBid M2 SecureTrade Onboarding Schema (Additive, Idempotent)
-- Database: PostgreSQL 16 + PostGIS 3.4
-- Safety: Additive only. No drops, no truncates, no destructive alterations.

-- ============================================================================
-- 1. Business Organisations & Memberships (KYB)
-- ============================================================================
CREATE TABLE IF NOT EXISTS organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  legal_name VARCHAR(180) NOT NULL,
  trading_name VARCHAR(160) NOT NULL,
  registration_number_masked VARCHAR(64) NOT NULL,
  tax_number_masked VARCHAR(64),
  business_type VARCHAR(48) NOT NULL DEFAULT 'sole_proprietor'
    CHECK (business_type IN ('sole_proprietor', 'limited_company', 'cooperative', 'partnership')),
  primary_district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  kyb_status VARCHAR(32) NOT NULL DEFAULT 'draft'
    CHECK (kyb_status IN ('draft', 'submitted', 'under_review', 'verified_active', 'rejected', 'suspended')),
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organisations_owner ON organisations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_organisations_status ON organisations(kyb_status);

CREATE TABLE IF NOT EXISTS organisation_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code VARCHAR(64) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'active'
    CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  invited_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organisation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_memberships_user ON organisation_memberships(user_id);

-- ============================================================================
-- 2. OTP Phone Control Challenges (Hashed only; never store raw OTP)
-- ============================================================================
CREATE TABLE IF NOT EXISTS verification_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  channel VARCHAR(32) NOT NULL DEFAULT 'sms_sandbox'
    CHECK (channel IN ('sms_sandbox', 'sms_live')),
  phone_e164 VARCHAR(20) NOT NULL,
  code_hash VARCHAR(128) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_challenges_case ON verification_challenges(case_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_challenges_user ON verification_challenges(user_id, created_at DESC);

-- ============================================================================
-- 3. Isolated Identity Vault (AES-256-GCM Encrypted at Rest) & JIT Access Log
-- ============================================================================
CREATE TABLE IF NOT EXISTS identity_vault_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  organisation_id UUID REFERENCES organisations(id) ON DELETE RESTRICT,
  document_type VARCHAR(48) NOT NULL CHECK (document_type IN (
    'nrc_front',
    'nrc_back',
    'passport',
    'selfie_supervised',
    'pacra_certificate',
    'tpin_certificate',
    'payout_account_proof'
  )),
  document_number_masked VARCHAR(64),
  ciphertext_b64 TEXT NOT NULL,
  iv_b64 VARCHAR(64) NOT NULL,
  auth_tag_b64 VARCHAR(64) NOT NULL,
  key_id VARCHAR(64) NOT NULL DEFAULT 'sandbox-aes256gcm-v1',
  sha256_fingerprint VARCHAR(64) NOT NULL,
  mime_type VARCHAR(64) NOT NULL DEFAULT 'application/json',
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  retention_until TIMESTAMPTZ NOT NULL,
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_records_case ON identity_vault_records(case_id);
CREATE INDEX IF NOT EXISTS idx_vault_records_user ON identity_vault_records(user_id);
CREATE INDEX IF NOT EXISTS idx_vault_records_fingerprint ON identity_vault_records(sha256_fingerprint);

CREATE TABLE IF NOT EXISTS vault_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_record_id UUID NOT NULL REFERENCES identity_vault_records(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  actor_role VARCHAR(64) NOT NULL,
  access_reason VARCHAR(300) NOT NULL,
  correlation_id VARCHAR(128),
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_access_logs_record ON vault_access_logs(vault_record_id);
CREATE INDEX IF NOT EXISTS idx_vault_access_logs_actor ON vault_access_logs(actor_user_id);

-- ============================================================================
-- 4. Independent Verification Appeals (Segregation of Duties Enforced in DB)
-- ============================================================================
CREATE TABLE IF NOT EXISTS verification_appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_reviewer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  appeal_reason TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'upheld', 'overturned')),
  appeals_officer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  decision_reason TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_appeal_independent CHECK (
    appeals_officer_id IS NULL
    OR (
      appeals_officer_id <> user_id
      AND (original_reviewer_id IS NULL OR appeals_officer_id <> original_reviewer_id)
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_verification_appeals_case ON verification_appeals(case_id);
CREATE INDEX IF NOT EXISTS idx_verification_appeals_status ON verification_appeals(status);

-- ============================================================================
-- 5. Risk Alerts & Holds (Duplicate Identity / Velocity / MNO Mismatch)
-- ============================================================================
CREATE TABLE IF NOT EXISTS risk_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  case_id UUID REFERENCES verification_cases(id) ON DELETE RESTRICT,
  alert_type VARCHAR(64) NOT NULL CHECK (alert_type IN (
    'duplicate_identity_document',
    'mno_name_mismatch',
    'otp_brute_force',
    'underage_applicant',
    'manual_risk_hold'
  )),
  severity VARCHAR(16) NOT NULL DEFAULT 'medium'
    CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status VARCHAR(24) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'cleared', 'hold_placed')),
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  assigned_analyst_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_alerts_status ON risk_alerts(status, severity);
CREATE INDEX IF NOT EXISTS idx_risk_alerts_user ON risk_alerts(user_id);
