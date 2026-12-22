-- 0016: Bank of Zambia (BoZ) Live Protected Payments & Escrow Ledger
-- Additive, idempotent migration (NO WIPE, NO OVERWRITE)

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  payment_rail TEXT NOT NULL,
  provider_name TEXT NOT NULL DEFAULT 'potai_boz_escrow',
  provider_reference TEXT NOT NULL UNIQUE,
  external_transaction_id TEXT,
  payer_phone_masked TEXT,
  amount_ngwee BIGINT NOT NULL CHECK (amount_ngwee > 0),
  platform_fee_ngwee BIGINT NOT NULL DEFAULT 0,
  seller_net_ngwee BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'ZMW',
  status TEXT NOT NULL DEFAULT 'authorized_escrow'
    CHECK (status IN ('initiated', 'pending_prompt', 'authorized_escrow', 'released_to_seller', 'refunded', 'failed')),
  is_live_boz BOOLEAN NOT NULL DEFAULT FALSE,
  escrow_held_at TIMESTAMPTZ,
  escrow_released_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  webhook_payload_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_order ON payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_buyer ON payment_transactions (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_seller ON payment_transactions (seller_id, created_at DESC);

-- Enable protected payment eligibility on active marketplace listings (additive)
UPDATE listings
SET protected_payment_eligible = TRUE, updated_at = NOW()
WHERE status = 'active' AND protected_payment_eligible = FALSE;
