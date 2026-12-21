-- Migration 0009: Admin Site Configuration & Branding Module (Additive, Non-Destructive)
-- Stores application-level branding, module toggles, and compliance notices in PostgreSQL.
-- Never stores secrets, API keys, or infrastructure credentials.

CREATE TABLE IF NOT EXISTS site_settings (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'default',
  brand_name VARCHAR(60) NOT NULL DEFAULT 'ZamBid',
  brand_primary_word VARCHAR(30) NOT NULL DEFAULT 'Zam',
  brand_accent_word VARCHAR(30) NOT NULL DEFAULT 'Bid',
  tagline VARCHAR(140) NOT NULL DEFAULT 'SecureTrade Zambia',
  hero_announcement TEXT,
  support_email VARCHAR(160) NOT NULL DEFAULT 'support@zambid.local',
  support_phone VARCHAR(40) NOT NULL DEFAULT '+260 963 328 807',
  primary_color_hex VARCHAR(16) NOT NULL DEFAULT '#198A00',
  accent_color_hex VARCHAR(16) NOT NULL DEFAULT '#EF7D00',
  highlight_color_hex VARCHAR(16) NOT NULL DEFAULT '#DE2010',
  enable_real_estate BOOLEAN NOT NULL DEFAULT TRUE,
  enable_auctions BOOLEAN NOT NULL DEFAULT TRUE,
  enable_make_offer BOOLEAN NOT NULL DEFAULT TRUE,
  enable_video_tours BOOLEAN NOT NULL DEFAULT TRUE,
  enable_mobile_install_prompt BOOLEAN NOT NULL DEFAULT TRUE,
  default_low_data_mode BOOLEAN NOT NULL DEFAULT FALSE,
  default_commission_bps INTEGER NOT NULL DEFAULT 400 CHECK (default_commission_bps BETWEEN 0 AND 2000),
  collection_desk_name VARCHAR(140) NOT NULL DEFAULT 'Zachi SecureTrade Desk, Solwezi',
  compliance_notice TEXT NOT NULL DEFAULT 'Operated under Zambian Data Protection Act No. 3 of 2021 standards. Payments operate in non-custodial / sandbox mode pending Bank of Zambia authorisation.',
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO site_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;
