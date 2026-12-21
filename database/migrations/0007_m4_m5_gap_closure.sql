-- ZamBid M4 & M5 Gap Closure: Moderated Messaging, Disputes/Appeals, Collection Desk & Maker-Checker Finance (Additive)

-- ============================================================================
-- 1. In-Platform Moderated Buyer-Seller Messaging (No Private Phone Leakage)
-- ============================================================================
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES listings(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES orders(id) ON DELETE RESTRICT,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL,
  is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  flagged_reason VARCHAR(240),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_msg_not_self CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(sender_id, recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_recipient_unread ON messages(recipient_id, read_at, created_at DESC);

-- ============================================================================
-- 2. M5 Collection Desk Handover & Inspection Records (Zachi Computer Centre)
-- ============================================================================
CREATE TABLE IF NOT EXISTS handover_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  agent_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  handover_code_verified BOOLEAN NOT NULL DEFAULT FALSE,
  inspection_outcome VARCHAR(32) NOT NULL CHECK (inspection_outcome IN ('passed', 'failed_mismatch', 'damaged')),
  serial_number_checked VARCHAR(120),
  notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handover_inspections_order ON handover_inspections(order_id);

-- ============================================================================
-- 3. M5 Evidence-Led Disputes & Independent Appeals
-- ============================================================================
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  opened_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  respondent_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category VARCHAR(48) NOT NULL CHECK (category IN (
    'item_not_received',
    'not_as_described',
    'damaged_in_transit',
    'handover_discrepancy',
    'other'
  )),
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open' CHECK (status IN (
    'open',
    'evidence_review',
    'resolved_buyer_refund',
    'resolved_seller_release',
    'appealed',
    'closed'
  )),
  dispute_officer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  resolution_note TEXT,
  appeals_officer_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  appeal_decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_dispute_appeal_independent CHECK (
    appeals_officer_id IS NULL OR dispute_officer_id IS NULL OR appeals_officer_id <> dispute_officer_id
  )
);

CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_disputes_order ON disputes(order_id);

-- ============================================================================
-- 4. M4 Finance Maker-Checker Settlement & Refund Proposals
-- ============================================================================
CREATE TABLE IF NOT EXISTS settlement_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  proposal_type VARCHAR(32) NOT NULL CHECK (proposal_type IN ('seller_settlement', 'buyer_refund')),
  amount_ngwee BIGINT NOT NULL CHECK (amount_ngwee > 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  proposer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approver_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved_executed', 'rejected')),
  proposer_note TEXT NOT NULL,
  approver_note TEXT,
  is_sandbox BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  CONSTRAINT chk_settlement_maker_checker CHECK (
    approver_user_id IS NULL OR approver_user_id <> proposer_user_id
  )
);

CREATE INDEX IF NOT EXISTS idx_settlement_proposals_status ON settlement_proposals(status, created_at DESC);
