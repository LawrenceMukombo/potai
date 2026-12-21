-- ZamBid M3 Commerce: Orders & Purchase History (Additive, Idempotent)
-- Currency: Integer minor units (ngwee; 1 ZMW = 100 ngwee)

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(32) NOT NULL UNIQUE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  district_id UUID REFERENCES districts(id) ON DELETE RESTRICT,
  pickup_point_id UUID REFERENCES pickup_points(id) ON DELETE RESTRICT,
  fulfilment_method VARCHAR(32) NOT NULL DEFAULT 'pickup_inspection'
    CHECK (fulfilment_method IN ('pickup_inspection', 'local_courier', 'arranged_collection')),
  status VARCHAR(32) NOT NULL DEFAULT 'placed'
    CHECK (status IN (
      'placed',
      'awaiting_handover',
      'in_transit',
      'ready_for_pickup',
      'delivered',
      'completed',
      'return_requested',
      'cancelled'
    )),
  payment_status VARCHAR(32) NOT NULL DEFAULT 'pending_direct_settlement'
    CHECK (payment_status IN (
      'pending_direct_settlement',
      'paid_at_collection',
      'protected_held',
      'released',
      'refunded'
    )),
  item_subtotal_ngwee BIGINT NOT NULL CHECK (item_subtotal_ngwee >= 0),
  delivery_fee_ngwee BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_ngwee >= 0),
  platform_commission_ngwee BIGINT NOT NULL DEFAULT 0 CHECK (platform_commission_ngwee >= 0),
  seller_proceeds_ngwee BIGINT NOT NULL DEFAULT 0 CHECK (seller_proceeds_ngwee >= 0),
  total_ngwee BIGINT NOT NULL CHECK (total_ngwee >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'ZMW' CHECK (currency = 'ZMW'),
  handover_code VARCHAR(16),
  tracking_note VARCHAR(240),
  buyer_note TEXT,
  return_reason TEXT,
  buyer_review_rating SMALLINT CHECK (buyer_review_rating IS NULL OR (buyer_review_rating >= 1 AND buyer_review_rating <= 5)),
  buyer_review_comment TEXT,
  reviewed_at TIMESTAMPTZ,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_placed ON orders(buyer_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_seller_placed ON orders(seller_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  listing_id UUID REFERENCES listings(id) ON DELETE RESTRICT,
  listing_slug VARCHAR(160) NOT NULL,
  title_snapshot VARCHAR(180) NOT NULL,
  image_url_snapshot VARCHAR(512),
  condition_snapshot VARCHAR(32) NOT NULL DEFAULT 'used_good',
  unit_price_ngwee BIGINT NOT NULL CHECK (unit_price_ngwee >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_ngwee BIGINT NOT NULL CHECK (line_total_ngwee >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
