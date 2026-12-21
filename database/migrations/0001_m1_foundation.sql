-- ZamBid M1 Foundation Schema (Additive, Idempotent)
-- Database: PostgreSQL 16 + PostGIS 3.4
-- Currency: Integer minor units (ngwee; 1 ZMW = 100 ngwee)
-- Timestamps: TIMESTAMPTZ (stored in UTC; displayed in Africa/Lusaka)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 1. Geography & Service Areas (Admin-managed; no residential coordinates)
-- ============================================================================
CREATE TABLE IF NOT EXISTS provinces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  province_id UUID NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  rollout_phase SMALLINT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  centroid GEOMETRY(Point, 4326),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_districts_province ON districts(province_id);
CREATE INDEX IF NOT EXISTS idx_districts_active ON districts(is_active);
CREATE INDEX IF NOT EXISTS idx_districts_centroid ON districts USING GIST(centroid);

CREATE TABLE IF NOT EXISTS service_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  delivery_base_fee_ngwee BIGINT NOT NULL DEFAULT 5000 CHECK (delivery_base_fee_ngwee >= 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pickup_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  operator_note VARCHAR(240),
  address_summary VARCHAR(240) NOT NULL,
  operating_hours VARCHAR(160),
  supports_inspection BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_proposed_pilot BOOLEAN NOT NULL DEFAULT TRUE,
  location GEOMETRY(Point, 4326),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pickup_points_district ON pickup_points(district_id);
CREATE INDEX IF NOT EXISTS idx_pickup_points_location ON pickup_points USING GIST(location);

-- ============================================================================
-- 2. Identity, Authentication, RBAC & SecureTrade Verification State Machine
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE,
  phone_e164 VARCHAR(20) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  account_status VARCHAR(32) NOT NULL DEFAULT 'applicant'
    CHECK (account_status IN ('applicant', 'active', 'restricted', 'suspended', 'closed')),
  verification_status VARCHAR(32) NOT NULL DEFAULT 'draft'
    CHECK (verification_status IN (
      'draft',
      'phone_control_pending',
      'phone_control_verified',
      'identity_review',
      'verified_active',
      'rejected',
      'suspended',
      'reverification_required'
    )),
  is_synthetic BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  legal_name VARCHAR(160) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  date_of_birth DATE NOT NULL,
  district_id UUID REFERENCES districts(id) ON DELETE RESTRICT,
  preferred_language VARCHAR(16) NOT NULL DEFAULT 'en',
  low_data_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
  code VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  scope VARCHAR(32) NOT NULL CHECK (scope IN ('public', 'account', 'organisation', 'operations', 'finance', 'governance', 'platform')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code VARCHAR(64) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  organisation_id UUID,
  granted_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  UNIQUE (user_id, role_code)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  refresh_token_hash VARCHAR(128) NOT NULL UNIQUE,
  user_agent VARCHAR(300),
  ip_prefix VARCHAR(64),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS verification_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  case_type VARCHAR(32) NOT NULL DEFAULT 'individual_kyc'
    CHECK (case_type IN ('individual_kyc', 'individual_seller', 'business_kyb', 'reverification', 'appeal')),
  status VARCHAR(32) NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft',
      'phone_control_pending',
      'phone_control_verified',
      'identity_review',
      'verified_active',
      'rejected',
      'suspended',
      'reverification_required'
    )),
  policy_version VARCHAR(32) NOT NULL DEFAULT 'v1.0-proposed',
  reviewer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  decision_reason TEXT,
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_no_self_review CHECK (reviewer_id IS NULL OR reviewer_id <> user_id)
);

CREATE INDEX IF NOT EXISTS idx_verification_cases_user ON verification_cases(user_id);

CREATE TABLE IF NOT EXISTS verification_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE RESTRICT,
  check_type VARCHAR(48) NOT NULL CHECK (check_type IN (
    'age_18_plus',
    'phone_control_otp',
    'sim_ownership_match',
    'identity_document',
    'liveness_or_supervised_review',
    'duplicate_identity_check',
    'payout_account_ownership'
  )),
  status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'passed', 'failed', 'expired', 'waived_not_permitted')),
  method VARCHAR(64) NOT NULL DEFAULT 'not_started',
  provider_ref VARCHAR(160),
  policy_version VARCHAR(32) NOT NULL DEFAULT 'v1.0-proposed',
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  review_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, check_type)
);

CREATE INDEX IF NOT EXISTS idx_verification_checks_case ON verification_checks(case_id);

CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  consent_type VARCHAR(64) NOT NULL,
  policy_version VARCHAR(32) NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_prefix VARCHAR(64)
);

-- ============================================================================
-- 3. Marketplace Catalogue (Public Discovery & Structured Categories)
-- ============================================================================
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES categories(id) ON DELETE RESTRICT,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  is_regulated BOOLEAN NOT NULL DEFAULT FALSE,
  checkout_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_inspection_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  pickup_point_id UUID REFERENCES pickup_points(id) ON DELETE RESTRICT,
  slug VARCHAR(160) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  condition VARCHAR(32) NOT NULL CHECK (condition IN ('new', 'like_new', 'used_good', 'used_fair', 'for_parts')),
  listing_type VARCHAR(32) NOT NULL DEFAULT 'fixed_price'
    CHECK (listing_type IN ('fixed_price', 'offer_enabled', 'inquiry_only', 'auction_gated')),
  status VARCHAR(32) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'moderation', 'active', 'reserved', 'sold', 'out_of_stock', 'expired', 'removed')),
  price_ngwee BIGINT NOT NULL CHECK (price_ngwee >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  quantity_available INTEGER NOT NULL DEFAULT 1 CHECK (quantity_available >= 0),
  known_defects TEXT,
  warranty_terms VARCHAR(240),
  return_terms VARCHAR(240),
  inspection_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  protected_payment_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  is_synthetic BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category_id);
CREATE INDEX IF NOT EXISTS idx_listings_district ON listings(district_id);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings(price_ngwee);
CREATE INDEX IF NOT EXISTS idx_listings_search ON listings USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')));

CREATE TABLE IF NOT EXISTS listing_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  url VARCHAR(512) NOT NULL,
  alt_text VARCHAR(240) NOT NULL,
  mime_type VARCHAR(64) NOT NULL DEFAULT 'image/svg+xml',
  sort_order INTEGER NOT NULL DEFAULT 0,
  exif_stripped BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. Policy, Feature Flags, Audit & Transactional Outbox
-- ============================================================================
CREATE TABLE IF NOT EXISTS policy_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_key VARCHAR(64) NOT NULL,
  version VARCHAR(32) NOT NULL,
  config_json JSONB NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_to TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (policy_key, version)
);

CREATE TABLE IF NOT EXISTS feature_flags (
  flag_key VARCHAR(80) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  requires_external_approval BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  actor_role VARCHAR(64),
  action VARCHAR(96) NOT NULL,
  resource_type VARCHAR(64) NOT NULL,
  resource_id VARCHAR(128),
  correlation_id VARCHAR(64) NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor ON audit_events(actor_user_id);

CREATE TABLE IF NOT EXISTS outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type VARCHAR(96) NOT NULL,
  aggregate_type VARCHAR(64) NOT NULL,
  aggregate_id VARCHAR(128) NOT NULL,
  payload_json JSONB NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'processed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events(status, next_attempt_at);
