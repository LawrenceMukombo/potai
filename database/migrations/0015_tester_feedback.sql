-- 0015: Tester Feedback & Product Reviews Module
-- Additive, idempotent migration (NO WIPE, NO OVERWRITE)

CREATE TABLE IF NOT EXISTS tester_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  tester_name TEXT NOT NULL,
  tester_contact TEXT,
  device_type TEXT NOT NULL DEFAULT 'android_apk'
    CHECK (device_type IN ('android_apk', 'ios_mobile', 'mobile_web', 'desktop_web')),
  overall_rating SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  ease_of_use_rating SMALLINT NOT NULL CHECK (ease_of_use_rating BETWEEN 1 AND 5),
  speed_rating SMALLINT NOT NULL CHECK (speed_rating BETWEEN 1 AND 5),
  design_rating SMALLINT NOT NULL CHECK (design_rating BETWEEN 1 AND 5),
  nps_score SMALLINT NOT NULL DEFAULT 8 CHECK (nps_score BETWEEN 0 AND 10),
  favorite_feature TEXT NOT NULL DEFAULT '',
  most_wanted_feature TEXT NOT NULL DEFAULT '',
  issues_encountered TEXT NOT NULL DEFAULT '',
  expectations_met TEXT NOT NULL DEFAULT 'mostly_met'
    CHECK (expectations_met IN ('exceeded', 'fully_met', 'mostly_met', 'needs_work')),
  additional_comments TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '1.0.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tester_feedback_created_at
  ON tester_feedback (created_at DESC);
