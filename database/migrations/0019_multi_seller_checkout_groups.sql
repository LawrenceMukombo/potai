-- 0019_multi_seller_checkout_groups.sql
-- Additive, non-destructive support for Multi-Seller Split Checkout Groups:
-- One buyer payment (checkout_group_id / checkout_group_ref) atomically splits into
-- independent per-seller sub-orders and per-seller BoZ escrow ledger allocations.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS checkout_group_id UUID NULL,
  ADD COLUMN IF NOT EXISTS checkout_group_ref VARCHAR(64) NULL;

CREATE INDEX IF NOT EXISTS idx_orders_checkout_group_id
  ON orders (checkout_group_id)
  WHERE checkout_group_id IS NOT NULL;

ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS checkout_group_id UUID NULL,
  ADD COLUMN IF NOT EXISTS checkout_group_ref VARCHAR(64) NULL;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_checkout_group_id
  ON payment_transactions (checkout_group_id)
  WHERE checkout_group_id IS NOT NULL;
