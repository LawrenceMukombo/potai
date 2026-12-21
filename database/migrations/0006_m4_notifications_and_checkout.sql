-- ZamBid M4 Foundation: Live Notifications & Append-Only Double-Entry Sandbox Ledger (Additive)

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category VARCHAR(32) NOT NULL DEFAULT 'system'
    CHECK (category IN ('order', 'bid', 'offer', 'verification', 'security', 'system')),
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  link_href VARCHAR(240),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);

-- Append-only Double-Entry Financial Ledger (Sandbox testing until BoZ partner live approval)
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id UUID NOT NULL,
  order_id UUID REFERENCES orders(id) ON DELETE RESTRICT,
  account_code VARCHAR(64) NOT NULL,
  direction VARCHAR(8) NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_ngwee BIGINT NOT NULL CHECK (amount_ngwee > 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  payment_rail VARCHAR(48) NOT NULL DEFAULT 'sandbox_momo',
  payer_phone_masked VARCHAR(32),
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_order ON ledger_entries(order_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_journal ON ledger_entries(journal_id);
