-- 0014: Self-hosted Mobile OTA (Over-The-Air) Release Management
-- Additive, idempotent migration (NO WIPE, NO OVERWRITE)

CREATE TABLE IF NOT EXISTS mobile_ota_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'production' CHECK (channel IN ('production', 'staging', 'beta')),
  platform TEXT NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios', 'all')),
  target_url TEXT NOT NULL DEFAULT 'https://potai.lamtoninvestments.com',
  min_native_version TEXT NOT NULL DEFAULT '1.0.0',
  release_notes TEXT NOT NULL DEFAULT '',
  is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  sha256_checksum TEXT,
  published_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (platform, channel, version)
);

CREATE INDEX IF NOT EXISTS idx_mobile_ota_active
  ON mobile_ota_releases (platform, channel, is_active, created_at DESC);

INSERT INTO mobile_ota_releases (
  version,
  channel,
  platform,
  target_url,
  min_native_version,
  release_notes,
  is_mandatory,
  is_active
)
VALUES (
  '1.0.0',
  'production',
  'android',
  'https://potai.lamtoninvestments.com',
  '1.0.0',
  'Initial Potai Android Enterprise release with Marketplace, Real Estate & Land, Services & Trades, AI Assistant, and Self-Hosted OTA.',
  FALSE,
  TRUE
)
ON CONFLICT (platform, channel, version) DO NOTHING;
