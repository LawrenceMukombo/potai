-- Migration 0011: Local Services & Trades Module + Configurable Category/Value Commission Rules (Additive)

CREATE TABLE IF NOT EXISTS service_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  slug VARCHAR(180) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  service_category VARCHAR(40) NOT NULL CHECK (service_category IN (
    'maids_cleaning',
    'carpentry',
    'welding_fabrication',
    'plumbing',
    'electrical_solar',
    'painting_tiling',
    'mechanics_auto',
    'landscaping_gardening',
    'tutoring_training',
    'catering_events',
    'transport_moving',
    'security_fencing',
    'other'
  )),
  pricing_model VARCHAR(24) NOT NULL DEFAULT 'fixed_job' CHECK (pricing_model IN (
    'fixed_job',
    'per_hour',
    'per_day',
    'per_month',
    'quote_on_site'
  )),
  rate_ngwee BIGINT NOT NULL CHECK (rate_ngwee > 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  suburb_area VARCHAR(140) NOT NULL,
  experience_years INTEGER NOT NULL DEFAULT 1 CHECK (experience_years >= 0 AND experience_years <= 60),
  availability_note VARCHAR(160) NOT NULL DEFAULT 'Mon–Sat, 07:30–17:30',
  background_checked BOOLEAN NOT NULL DEFAULT TRUE,
  tools_included BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_listings_status_cat ON service_listings(status, service_category);
CREATE INDEX IF NOT EXISTS idx_service_listings_district ON service_listings(district_id);

CREATE TABLE IF NOT EXISTS service_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES service_listings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  preferred_date DATE,
  location_area VARCHAR(160) NOT NULL,
  proposed_budget_ngwee BIGINT NOT NULL CHECK (proposed_budget_ngwee > 0),
  commission_bps_applied INTEGER NOT NULL DEFAULT 500,
  commission_ngwee BIGINT NOT NULL DEFAULT 0,
  commission_rule_name VARCHAR(120),
  job_details TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed', 'cancelled')),
  provider_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_service_booking_not_self CHECK (customer_id <> provider_id)
);

CREATE INDEX IF NOT EXISTS idx_service_bookings_provider ON service_bookings(provider_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_bookings_customer ON service_bookings(customer_id, created_at DESC);

-- Configurable Commission Rules by Scope, Category, and/or Transaction Value Tier
CREATE TABLE IF NOT EXISTS commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  scope VARCHAR(24) NOT NULL CHECK (scope IN ('marketplace', 'real_estate', 'services', 'all')),
  category_code VARCHAR(64),
  min_value_ngwee BIGINT NOT NULL DEFAULT 0 CHECK (min_value_ngwee >= 0),
  max_value_ngwee BIGINT CHECK (max_value_ngwee IS NULL OR max_value_ngwee >= min_value_ngwee),
  commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 5000),
  flat_fee_ngwee BIGINT NOT NULL DEFAULT 0 CHECK (flat_fee_ngwee >= 0),
  priority INTEGER NOT NULL DEFAULT 100 CHECK (priority BETWEEN 1 AND 1000),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commission_rules_lookup ON commission_rules(is_active, scope, priority);

INSERT INTO commission_rules (code, name, scope, category_code, min_value_ngwee, max_value_ngwee, commission_bps, flat_fee_ngwee, priority, is_active)
VALUES
  ('mkt_high_value_3pct', 'Marketplace High-Value Tier (> K10,000)', 'marketplace', NULL, 10_000_00, NULL, 300, 0, 20, TRUE),
  ('mkt_standard_4pct', 'Marketplace Standard Tier (K0 – K10,000)', 'marketplace', NULL, 0, 10_000_00, 400, 0, 50, TRUE),
  ('re_sale_2pct', 'Real Estate & Land — Property Sales', 'real_estate', 'for_sale', 0, NULL, 200, 0, 15, TRUE),
  ('re_rent_5pct', 'Real Estate — Monthly Rentals & Leases', 'real_estate', 'for_rent', 0, NULL, 500, 0, 15, TRUE),
  ('svc_maids_5pct', 'Services — Maids & Domestic Cleaning', 'services', 'maids_cleaning', 0, NULL, 500, 0, 10, TRUE),
  ('svc_large_project_5pct', 'Services — Large Projects (> K15,000)', 'services', NULL, 15_000_00, NULL, 500, 0, 20, TRUE),
  ('svc_trades_standard_8pct', 'Services — Skilled Trades & General (Up to K15,000)', 'services', NULL, 0, 15_000_00, 800, 0, 50, TRUE)
ON CONFLICT (code) DO NOTHING;
