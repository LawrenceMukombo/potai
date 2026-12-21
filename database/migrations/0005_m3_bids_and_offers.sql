-- ZamBid M3.1 Selling Formats: Direct Sale, Make an Offer, and Timed Auction Bidding (Additive)
-- Currency: Integer minor units (ngwee; 1 ZMW = 100 ngwee)

-- Expand listing_type check constraint safely to include 'auction_bid'
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_listing_type_check;
ALTER TABLE listings
  ADD CONSTRAINT listings_listing_type_check
  CHECK (listing_type IN ('fixed_price', 'offer_enabled', 'auction_bid', 'inquiry_only', 'auction_gated'));

-- Additive nullable columns on listings for Auction & Make-an-Offer support
ALTER TABLE listings ADD COLUMN IF NOT EXISTS starting_bid_ngwee BIGINT CHECK (starting_bid_ngwee IS NULL OR starting_bid_ngwee >= 0);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS current_bid_ngwee BIGINT CHECK (current_bid_ngwee IS NULL OR current_bid_ngwee >= 0);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS bid_increment_ngwee BIGINT NOT NULL DEFAULT 5000 CHECK (bid_increment_ngwee >= 100);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS auction_ends_at TIMESTAMPTZ;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS min_offer_ngwee BIGINT CHECK (min_offer_ngwee IS NULL OR min_offer_ngwee >= 0);

-- ============================================================================
-- 1. Server-Authoritative Auction Bids
-- ============================================================================
CREATE TABLE IF NOT EXISTS listing_bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  bidder_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_ngwee BIGINT NOT NULL CHECK (amount_ngwee > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listing_bids_listing ON listing_bids(listing_id, amount_ngwee DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listing_bids_bidder ON listing_bids(bidder_id, created_at DESC);

-- ============================================================================
-- 2. Make an Offer Negotiations
-- ============================================================================
CREATE TABLE IF NOT EXISTS listing_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  offer_amount_ngwee BIGINT NOT NULL CHECK (offer_amount_ngwee > 0),
  counter_amount_ngwee BIGINT CHECK (counter_amount_ngwee IS NULL OR counter_amount_ngwee > 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'countered', 'declined', 'expired')),
  buyer_message VARCHAR(400),
  seller_note VARCHAR(400),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '48 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_offer_not_self CHECK (buyer_id <> seller_id)
);

CREATE INDEX IF NOT EXISTS idx_listing_offers_listing ON listing_offers(listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listing_offers_seller ON listing_offers(seller_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listing_offers_buyer ON listing_offers(buyer_id, created_at DESC);
