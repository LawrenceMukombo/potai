-- 0018: Soft-Archive & Duplicate Moderation Support for Tester Feedback
-- Additive, idempotent migration (NO WIPE, NO HARD DELETE)

ALTER TABLE tester_feedback
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tester_feedback_status_created
  ON tester_feedback (status, created_at DESC);
