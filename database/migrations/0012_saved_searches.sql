-- Migration 0012: Saved Searches & Automatic Match Notifications (Additive, Non-Destructive)

CREATE TABLE IF NOT EXISTS saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  scope VARCHAR(24) NOT NULL DEFAULT 'marketplace' CHECK (scope IN ('marketplace', 'real_estate', 'services')),
  query_text VARCHAR(160),
  category_code VARCHAR(64),
  district_code VARCHAR(32),
  min_price_ngwee BIGINT CHECK (min_price_ngwee IS NULL OR min_price_ngwee >= 0),
  max_price_ngwee BIGINT CHECK (max_price_ngwee IS NULL OR max_price_ngwee >= 0),
  notify_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_searches_user ON saved_searches(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_searches_active_scope ON saved_searches(notify_enabled, scope);
