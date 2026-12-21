/**
 * Human-readable display formatters for ZamBid roles, statuses, checks, conditions, and document types.
 */

export function humanizeCode(code: string | null | undefined): string {
  if (!code) return '—';
  return code
    .replaceAll('_', ' ')
    .replaceAll('-', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  applicant: 'Applicant',
  active: 'Active',
  restricted: 'Restricted',
  suspended: 'Suspended',
  closed: 'Closed',
};

const VERIFICATION_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  phone_control_pending: 'Phone Verification Pending',
  phone_control_verified: 'Phone Verified (ID Pending)',
  identity_review: 'Under Identity Review',
  verified_active: 'Verified & Active',
  rejected: 'Not Approved',
  suspended: 'Suspended',
  reverification_required: 'Re-verification Required',
};

const ROLE_LABELS: Record<string, string> = {
  visitor: 'Visitor',
  applicant: 'Applicant',
  verified_buyer: 'Verified Buyer',
  verified_individual_seller: 'Verified Seller',
  business_owner: 'Business Owner',
  business_staff: 'Business Staff',
  procurement_buyer: 'Procurement Buyer',
  approved_supplier: 'Approved Supplier',
  collection_agent: 'Collection Agent',
  courier_operator: 'Courier Operator',
  kyc_reviewer: 'KYC Reviewer',
  moderator: 'Moderator',
  risk_analyst: 'Risk Analyst',
  dispute_officer: 'Dispute Officer',
  appeals_officer: 'Appeals Officer',
  finance_reconciler: 'Finance Reconciler',
  settlement_approver: 'Settlement Approver',
  support_officer: 'Support Officer',
  compliance_officer: 'Compliance Officer',
  auditor: 'Auditor',
  config_admin: 'Configuration Admin',
  superadmin: 'Super Administrator',
};

const CHECK_TYPE_LABELS: Record<string, string> = {
  age_18_plus: 'Age 18+ Verification',
  phone_control_otp: 'Phone Number OTP Control',
  sim_ownership_match: 'Mobile Carrier SIM Ownership',
  identity_document: 'Government ID Document',
  liveness_or_supervised_review: 'Identity Liveness & Review',
  duplicate_identity_check: 'Duplicate Identity Screening',
  payout_account_ownership: 'Payout Account Ownership',
};

const CHECK_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  passed: 'Verified',
  failed: 'Action Required',
  expired: 'Expired',
  waived_not_permitted: 'Required',
};

const CHECK_METHOD_LABELS: Record<string, string> = {
  not_started: 'Not yet started',
  dob_policy_check: 'Date of birth check',
  dob_declaration_pending_id_corroboration: 'Age declared (awaiting ID check)',
  sandbox_otp_issued: 'SMS OTP sent',
  sandbox_otp_verified: 'SMS OTP confirmed',
  synthetic_otp_sandbox: 'SMS OTP confirmed',
  awaiting_mno_match: 'Awaiting mobile carrier check',
  sandbox_mno_airtel: 'Airtel Zambia carrier match',
  sandbox_mno_mtn: 'MTN Zambia carrier match',
  sandbox_mno_zamtel: 'Zamtel carrier match',
  sandbox_vault_encrypted: 'Encrypted ID vault submission',
  sandbox_supervised_selfie: 'Supervised identity photo',
  sandbox_payout_proof: 'Payout account proof',
  sha256_fingerprint_check: 'Automated duplicate screening',
  supervised_kyc_review: 'Approved by KYC Reviewer',
  synthetic_sandbox_fixture: 'Verified account',
  synthetic_seed: 'Verified account',
  local_admin_bootstrap: 'Administrator verified',
};

const CASE_TYPE_LABELS: Record<string, string> = {
  individual_kyc: 'Individual Buyer KYC',
  individual_seller: 'Individual Seller KYC',
  business_kyb: 'Business KYB',
  reverification: 'Re-verification',
  appeal: 'Verification Appeal',
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  nrc_front: 'Zambian NRC (Front)',
  nrc_back: 'Zambian NRC (Back)',
  passport: 'Passport Bio Page',
  selfie_supervised: 'Supervised Identity Photo',
  pacra_certificate: 'PACRA Certificate',
  tpin_certificate: 'ZRA TPIN Certificate',
  payout_account_proof: 'Payout Account Proof',
};

const ALERT_TYPE_LABELS: Record<string, string> = {
  duplicate_identity_document: 'Duplicate Identity Document',
  mno_name_mismatch: 'Carrier Subscriber Name Mismatch',
  otp_brute_force: 'Excessive OTP Attempts',
  underage_applicant: 'Age Requirement Not Met',
  manual_risk_hold: 'Manual Risk Hold',
};

const ALERT_STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  investigating: 'Under Investigation',
  cleared: 'Cleared',
  hold_placed: 'Account Hold Placed',
};

const LISTING_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Pending Review',
  moderation: 'In Moderation',
  active: 'Live',
  reserved: 'Reserved',
  sold: 'Sold',
  out_of_stock: 'Out of Stock',
  expired: 'Expired',
  removed: 'Archived',
};

const CONDITION_LABELS: Record<string, string> = {
  new: 'Brand New',
  like_new: 'Like New',
  used_good: 'Used — Good',
  used_fair: 'Used — Fair',
  for_parts: 'For Parts',
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  placed: 'Order Placed',
  awaiting_handover: 'Awaiting Seller Handover',
  in_transit: 'In Transit',
  ready_for_pickup: 'Ready for Pickup & Inspection',
  delivered: 'Delivered',
  completed: 'Completed',
  return_requested: 'Return Requested',
  cancelled: 'Cancelled',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending_direct_settlement: 'Pay at Supervised Collection',
  paid_at_collection: 'Settled at Collection',
  protected_held: 'Protected Hold',
  released: 'Released to Seller',
  refunded: 'Refunded',
};

const FULFILMENT_LABELS: Record<string, string> = {
  pickup_inspection: 'Supervised Pickup & Inspection',
  local_courier: 'Local District Courier',
  arranged_collection: 'Arranged Collection',
};

const SELLING_FORMAT_LABELS: Record<string, string> = {
  fixed_price: 'Direct Sale',
  offer_enabled: 'Buy It Now / Make an Offer',
  auction_bid: 'Timed Auction',
  inquiry_only: 'Moderated Inquiry',
};

const PROPERTY_TRANSACTION_LABELS: Record<string, string> = {
  for_sale: 'For Sale',
  for_rent: 'For Rent',
  lease_commercial: 'Commercial Lease',
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  bedsitter: 'Bedsitter / Studio',
  house: 'House',
  apartment: 'Apartment',
  residential_plot: 'Residential Plot',
  commercial_land: 'Commercial Land',
  farm_smallholding: 'Farm / Smallholding',
  commercial_building: 'Commercial Building',
  boarding_house: 'Boarding House',
};

const PROPERTY_TENURE_LABELS: Record<string, string> = {
  certificate_of_title: 'Certificate of Title',
  council_offer_letter: 'Council Offer Letter',
  traditional_customary: "Traditional / Chief's Consent",
  leasehold: 'Leasehold',
  not_applicable: 'Rental / Tenancy',
};

const PROPERTY_STATUS_LABELS: Record<string, string> = {
  active: 'Available',
  under_offer: 'Under Offer',
  rented: 'Rented',
  sold: 'Sold',
  archived: 'Archived',
};

const PRICE_PERIOD_LABELS: Record<string, string> = {
  total: '',
  once_off: '',
  per_month: '/ month',
  per_year: '/ year',
};

const PROPERTY_INQUIRY_TYPE_LABELS: Record<string, string> = {
  viewing_request: 'Viewing Request',
  purchase_offer: 'Purchase Offer',
  rental_application: 'Rental Application',
};

const PROPERTY_INQUIRY_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending Owner Review',
  accepted: 'Accepted',
  declined: 'Declined',
  completed: 'Completed',
};

const SERVICE_CATEGORY_LABELS: Record<string, string> = {
  maids_cleaning: 'Maids & Domestic Cleaning',
  carpentry: 'Carpentry & Joinery',
  welding_fabrication: 'Welding & Metal Fabrication',
  plumbing: 'Plumbing & Borehole',
  electrical_solar: 'Electrical & Solar',
  painting_tiling: 'Painting & Tiling',
  mechanics_auto: 'Auto Mechanics & 4x4',
  landscaping_gardening: 'Landscaping & Gardening',
  tutoring_training: 'Tutoring & Training',
  catering_events: 'Catering & Events',
  transport_moving: 'Moving & Truck Hire',
  security_fencing: 'Security, CCTV & Fencing',
  other: 'Other Local Services',
};

const SERVICE_PRICING_LABELS: Record<string, string> = {
  fixed_job: 'starting / job',
  per_hour: '/ hour',
  per_day: '/ day',
  per_month: '/ month',
  quote_on_site: 'on-site quote',
};

const COMMISSION_SCOPE_LABELS: Record<string, string> = {
  marketplace: 'Marketplace Items',
  real_estate: 'Real Estate & Land',
  services: 'Services & Trades',
  all: 'All Modules (Global)',
};

export const formatAccountStatus = (v: string) => ACCOUNT_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatVerificationStatus = (v: string) => VERIFICATION_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatRole = (v: string) => ROLE_LABELS[v] ?? humanizeCode(v);
export const formatCheckType = (v: string) => CHECK_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatCheckStatus = (v: string) => CHECK_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatCheckMethod = (v: string) => CHECK_METHOD_LABELS[v] ?? humanizeCode(v);
export const formatCaseType = (v: string) => CASE_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatDocumentType = (v: string) => DOCUMENT_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatAlertType = (v: string) => ALERT_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatAlertStatus = (v: string) => ALERT_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatListingStatus = (v: string) => LISTING_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatCondition = (v: string) => CONDITION_LABELS[v] ?? humanizeCode(v);
export const formatOrderStatus = (v: string) => ORDER_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatPaymentStatus = (v: string) => PAYMENT_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatFulfilmentMethod = (v: string) => FULFILMENT_LABELS[v] ?? humanizeCode(v);
export const formatSellingFormat = (v: string) => SELLING_FORMAT_LABELS[v] ?? humanizeCode(v);
export const formatPropertyTransactionType = (v: string) => PROPERTY_TRANSACTION_LABELS[v] ?? humanizeCode(v);
export const formatPropertyType = (v: string) => PROPERTY_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatTenureType = (v: string) => PROPERTY_TENURE_LABELS[v] ?? humanizeCode(v);
export const formatPropertyStatus = (v: string) => PROPERTY_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatPricePeriod = (v: string) => PRICE_PERIOD_LABELS[v] ?? '';
export const formatPropertyInquiryType = (v: string) => PROPERTY_INQUIRY_TYPE_LABELS[v] ?? humanizeCode(v);
export const formatPropertyInquiryStatus = (v: string) => PROPERTY_INQUIRY_STATUS_LABELS[v] ?? humanizeCode(v);
export const formatServiceCategory = (v: string) => SERVICE_CATEGORY_LABELS[v] ?? humanizeCode(v);
export const formatServicePricing = (v: string) => SERVICE_PRICING_LABELS[v] ?? humanizeCode(v);
export const formatCommissionScope = (v: string) => COMMISSION_SCOPE_LABELS[v] ?? humanizeCode(v);
