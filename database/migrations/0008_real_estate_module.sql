-- ZamBid Real Estate & Land Module (For Sale, For Rent, Plots, Farms & Commercial) — Additive

CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  district_id UUID NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
  slug VARCHAR(180) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  transaction_type VARCHAR(24) NOT NULL CHECK (transaction_type IN ('for_sale', 'for_rent', 'lease_commercial')),
  property_type VARCHAR(32) NOT NULL CHECK (property_type IN (
    'house',
    'apartment',
    'residential_plot',
    'commercial_land',
    'farm_smallholding',
    'commercial_building',
    'boarding_house'
  )),
  tenure_type VARCHAR(32) NOT NULL DEFAULT 'certificate_of_title' CHECK (tenure_type IN (
    'certificate_of_title',
    'council_offer_letter',
    'traditional_customary',
    'leasehold',
    'not_applicable'
  )),
  price_ngwee BIGINT NOT NULL CHECK (price_ngwee > 0),
  price_period VARCHAR(16) NOT NULL DEFAULT 'total' CHECK (price_period IN ('total', 'per_month', 'per_year')),
  deposit_ngwee BIGINT CHECK (deposit_ngwee IS NULL OR deposit_ngwee >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  suburb_area VARCHAR(140) NOT NULL,
  bedrooms INTEGER CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms INTEGER CHECK (bathrooms IS NULL OR bathrooms >= 0),
  area_sqm NUMERIC(12,2) CHECK (area_sqm IS NULL OR area_sqm >= 0),
  area_hectares NUMERIC(10,3) CHECK (area_hectares IS NULL OR area_hectares >= 0),
  furnished BOOLEAN NOT NULL DEFAULT FALSE,
  has_borehole BOOLEAN NOT NULL DEFAULT FALSE,
  has_solar_backup BOOLEAN NOT NULL DEFAULT FALSE,
  has_wall_fence BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'under_offer', 'rented', 'sold', 'archived')),
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_status_tx ON properties(status, transaction_type);
CREATE INDEX IF NOT EXISTS idx_properties_district ON properties(district_id);
CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(property_type);
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(price_ngwee);

CREATE TABLE IF NOT EXISTS property_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  applicant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  inquiry_type VARCHAR(32) NOT NULL CHECK (inquiry_type IN ('viewing_request', 'purchase_offer', 'rental_application')),
  proposed_amount_ngwee BIGINT CHECK (proposed_amount_ngwee IS NULL OR proposed_amount_ngwee > 0),
  preferred_date DATE,
  lease_months INTEGER CHECK (lease_months IS NULL OR (lease_months >= 1 AND lease_months <= 120)),
  message TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
  owner_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_property_inquiry_not_self CHECK (applicant_id <> owner_id)
);

CREATE INDEX IF NOT EXISTS idx_property_inquiries_owner ON property_inquiries(owner_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_applicant ON property_inquiries(applicant_id, created_at DESC);
