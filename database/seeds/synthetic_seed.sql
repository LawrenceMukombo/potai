-- ZamBid Synthetic Development Seed (Idempotent / Upsert Only)
-- WARNING: All accounts and listings here are clearly labelled [SYNTHETIC DEV DATA].
-- Never run synthetic user/listing seeds in a production environment.

-- 1. RBAC Roles
INSERT INTO roles (code, name, scope, description) VALUES
  ('visitor', 'Visitor', 'public', 'Public catalogue browse and search only'),
  ('applicant', 'Applicant', 'account', 'Onboarding, verification status, corrections, and appeals; no trading'),
  ('verified_buyer', 'Verified Buyer', 'account', 'Purchase, make offers, track orders, open disputes, and review completed purchases'),
  ('verified_individual_seller', 'Verified Individual Seller', 'account', 'Buyer privileges plus listing, inventory, and fulfilment management'),
  ('business_owner', 'Business Owner', 'organisation', 'KYB, storefront, staff management, inventory, orders, and invoices'),
  ('business_staff', 'Business Staff', 'organisation', 'Owner-granted granular organisation permissions'),
  ('procurement_buyer', 'Procurement Buyer', 'organisation', 'Gated B2B RFQ publishing and award decisions'),
  ('approved_supplier', 'Approved Supplier', 'organisation', 'Gated B2B confidential quotation submission'),
  ('collection_agent', 'Collection / Inspection Agent', 'operations', 'Task-scoped custody, inspection, and handover verification'),
  ('courier_operator', 'Courier Operator', 'operations', 'Task-scoped parcel transfer and delivery confirmation'),
  ('kyc_reviewer', 'KYC Reviewer', 'operations', 'Audited identity verification review; cannot self-review or settle funds'),
  ('moderator', 'Moderator', 'operations', 'Listing, chat abuse, review, and prohibited-item moderation'),
  ('risk_analyst', 'Risk Analyst', 'operations', 'Fraud alerts, documented holds, and risk review'),
  ('dispute_officer', 'Dispute Officer', 'operations', 'Evidence-led dispute adjudication separated from finance'),
  ('appeals_officer', 'Appeals Officer', 'operations', 'Independent second-level appeal adjudication'),
  ('finance_reconciler', 'Finance Reconciler', 'finance', 'Provider reconciliation and maker proposals for eligible settlement/refund'),
  ('settlement_approver', 'Settlement Approver', 'finance', 'Checker approval for eligible provider release/refund actions'),
  ('support_officer', 'Support Officer', 'operations', 'Scoped customer support without vault or payment override privileges'),
  ('compliance_officer', 'Compliance & Privacy Officer', 'governance', 'Data protection, retention, and regulatory oversight'),
  ('auditor', 'Auditor', 'governance', 'Read-only scoped inspection of audit logs and ledgers'),
  ('config_admin', 'Configuration Administrator', 'platform', 'Effective-dated policy, geography, category, and feature flag management'),
  ('superadmin', 'Break-Glass Superadministrator', 'platform', 'Dual-controlled emergency recovery with full audit')
ON CONFLICT (code) DO NOTHING;

-- 2. Geography (North-Western Province — Phase 1 Active: Solwezi, Manyama, Kalumbila)
INSERT INTO provinces (code, name, is_active) VALUES
  ('ZM-NW', 'North-Western Province', TRUE)
ON CONFLICT (code) DO NOTHING;

WITH nw AS (SELECT id FROM provinces WHERE code = 'ZM-NW')
INSERT INTO districts (province_id, code, name, rollout_phase, is_active, centroid)
SELECT nw.id, d.code, d.name, d.phase, d.active, ST_SetSRID(ST_MakePoint(d.lon, d.lat), 4326)
FROM nw,
(VALUES
  ('SOLWEZI', 'Solwezi', 1, TRUE, 26.3894, -12.1688),
  ('MANYAMA', 'Manyama', 1, TRUE, 26.1531, -12.1869),
  ('KALUMBILA', 'Kalumbila', 1, TRUE, 25.3586, -12.2442),
  ('KASEMPA', 'Kasempa', 2, FALSE, 25.8338, -13.4584),
  ('MUSHINDAMO', 'Mushindamo', 2, FALSE, 26.9000, -12.2500),
  ('MUFUMBWE', 'Mufumbwe', 2, FALSE, 24.8000, -13.6833),
  ('KABOMPO', 'Kabompo', 3, FALSE, 24.2008, -13.5927),
  ('MANYINGA', 'Manyinga', 3, FALSE, 24.1667, -13.2167),
  ('ZAMBEZI', 'Zambezi', 3, FALSE, 23.1047, -13.5432),
  ('CHAVUMA', 'Chavuma', 3, FALSE, 22.6833, -13.0833),
  ('MWINILUNGA', 'Mwinilunga', 3, FALSE, 24.4293, -11.7358),
  ('IKELENGE', 'Ikelenge', 3, FALSE, 24.2667, -11.2333)
) AS d(code, name, phase, active, lon, lat)
ON CONFLICT (code) DO NOTHING;

-- Service Zones for Phase 1
INSERT INTO service_zones (district_id, code, name, delivery_base_fee_ngwee, is_active)
SELECT id, 'SOLWEZI-CBD', 'Solwezi Central & Urban Corridor', 5000, TRUE FROM districts WHERE code = 'SOLWEZI'
ON CONFLICT (code) DO NOTHING;

INSERT INTO service_zones (district_id, code, name, delivery_base_fee_ngwee, is_active)
SELECT id, 'MANYAMA-CORRIDOR', 'Manyama Commercial Corridor', 6500, TRUE FROM districts WHERE code = 'MANYAMA'
ON CONFLICT (code) DO NOTHING;

INSERT INTO service_zones (district_id, code, name, delivery_base_fee_ngwee, is_active)
SELECT id, 'KALUMBILA-TOWN', 'Kalumbila Town & Mine Corridor', 8500, TRUE FROM districts WHERE code = 'KALUMBILA'
ON CONFLICT (code) DO NOTHING;

-- Proposed Pilot Pickup Point (Zachi Computer Centre — subject to agreement & insurance)
INSERT INTO pickup_points (
  district_id, code, name, operator_note, address_summary, operating_hours,
  supports_inspection, is_active, is_proposed_pilot, location
)
SELECT
  id,
  'SOLWEZI-ZACHI-01',
  'Zachi Computer Centre — SecureTrade Desk [PROPOSED PILOT]',
  'Candidate pilot collection & inspection counter subject to formal agreement, staffing, and insurance.',
  'Solwezi Town Centre, North-Western Province, Zambia',
  'Mon–Sat 08:30–17:00 CAT (Proposed)',
  TRUE,
  TRUE,
  TRUE,
  ST_SetSRID(ST_MakePoint(26.3894, -12.1688), 4326)
FROM districts WHERE code = 'SOLWEZI'
ON CONFLICT (code) DO NOTHING;

-- 3. Categories (Initial Pilot Categories + Regulated/Gated Categories)
INSERT INTO categories (slug, name, description, is_regulated, checkout_enabled, requires_inspection_eligible, sort_order, is_active) VALUES
  ('electronics', 'Electronics', 'Laptops, smartphones, televisions, cameras, and ICT accessories', FALSE, TRUE, TRUE, 10, TRUE),
  ('home-living', 'Home & Living', 'Furniture, kitchenware, and household appliances', FALSE, TRUE, FALSE, 20, TRUE),
  ('hardware-tools', 'Hardware & Tools', 'Hand tools, power tools, PPE, and construction hardware', FALSE, TRUE, TRUE, 30, TRUE),
  ('solar-energy', 'Solar & Energy', 'Solar panels, inverters, batteries, and backup power', FALSE, TRUE, TRUE, 40, TRUE),
  ('agriculture', 'Agriculture & Farm Goods', 'Selected farm produce, tools, and agricultural inputs', FALSE, TRUE, FALSE, 50, TRUE),
  ('education', 'Education & Books', 'Textbooks, stationery, and learning equipment', FALSE, TRUE, FALSE, 60, TRUE),
  ('fashion', 'Fashion & Apparel', 'Clothing, footwear, and everyday accessories', FALSE, TRUE, FALSE, 70, TRUE),
  ('vehicles', 'Motor Vehicles [Moderated Inquiry]', 'Cars, trucks, motorcycles, and spares — moderated inquiry only until compliance clears', TRUE, FALSE, TRUE, 80, TRUE),
  ('property', 'Property [Moderated Inquiry]', 'Houses, plots, and commercial rentals — moderated inquiry only', TRUE, FALSE, FALSE, 90, TRUE),
  ('industrial-machinery', 'Mining & Industrial Machinery [Moderated]', 'Heavy equipment and industrial spares — moderated inquiry only', TRUE, FALSE, TRUE, 100, TRUE),
  ('services', 'Professional Services [Gated]', 'Vetted local services — inquiry mode pending M7 booking gate', TRUE, FALSE, FALSE, 110, TRUE),
  ('equipment-hire', 'Equipment Hire & Rentals [Gated]', 'Generators, tents, and tools — disabled until deposit partner gate clears', TRUE, FALSE, TRUE, 120, TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 4. Feature Flags (Production-Safe Fail-Closed Defaults)
INSERT INTO feature_flags (flag_key, enabled, requires_external_approval, description) VALUES
  ('sandbox_mode', TRUE, FALSE, 'Marks environment as synthetic/sandbox mode for development and testing'),
  ('protected_payment_live', FALSE, TRUE, 'Bank of Zambia-authorised safeguarded conditional payment checkout'),
  ('biometric_liveness_live', FALSE, TRUE, 'Live biometric liveness capture — disabled pending DPC legal basis and approval'),
  ('mno_sim_match_live', FALSE, TRUE, 'Live MTN/Airtel/Zamtel subscriber-match API integration'),
  ('auctions_enabled', FALSE, TRUE, 'Controlled timed auctions — gated pending auctioneer licensing and M7 validation'),
  ('rfq_enabled', FALSE, FALSE, 'B2B reverse marketplace and quotation module (M7)'),
  ('ai_listing_assistant_enabled', FALSE, TRUE, 'AI-assisted listing draft suggestions — disabled until privacy/provider gate clears')
ON CONFLICT (flag_key) DO NOTHING;

-- 5. Effective-Dated Proposed Policy Version
INSERT INTO policy_versions (policy_key, version, config_json) VALUES
  (
    'commerce_fees',
    'v1.0-proposed',
    '{
      "status": "proposed_hypothesis_pending_founder_approval",
      "currency": "ZMW",
      "basicListingFeeNgwee": 0,
      "retailCommissionBps": 400,
      "retailCommissionRangeBps": [300, 500],
      "acceptanceWindowHoursStandard": 48,
      "acceptanceWindowHoursHighValue": 72,
      "disputeAckHours": 24,
      "disputeEvidenceBusinessDays": 2,
      "disputeResolutionBusinessDays": [5, 10],
      "disputeAppealBusinessDays": 5
    }'::jsonb
  )
ON CONFLICT (policy_key, version) DO NOTHING;
