import { z } from 'zod';
import { isValidZambianE164, normaliseZambianPhone } from './phone.js';

export const zambianPhoneSchema = z
  .string()
  .trim()
  .transform(normaliseZambianPhone)
  .refine(isValidZambianE164, {
    message: 'Enter a valid Zambian mobile number in E.164 format (e.g. +260971234567 or 0971234567).',
  });

export const registerApplicantSchema = z.object({
  legalName: z.string().trim().min(3, 'Legal name must be at least 3 characters').max(160),
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD'),
  phone: zambianPhoneSchema,
  email: z.string().trim().email('Invalid email address').max(255).optional().or(z.literal('')),
  districtCode: z.string().trim().min(2).max(64),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/\d/, 'Password must include a number'),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the ZamBid terms and privacy notice to register.' }),
  }),
  confirmedAge18Plus: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm that you are 18 years or older.' }),
  }),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Phone number or email is required').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export const listingConditionSchema = z.enum([
  'new',
  'like_new',
  'used_good',
  'used_fair',
  'for_parts',
]);

export const listingsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  district: z.string().trim().max(64).optional(),
  condition: listingConditionSchema.optional(),
  listingType: z.enum(['fixed_price', 'offer_enabled', 'auction_bid', 'inquiry_only']).optional(),
  minPriceNgwee: z.coerce.number().int().min(0).optional(),
  maxPriceNgwee: z.coerce.number().int().min(0).optional(),
  inspectionEligible: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(40).default(12),
});

export const listingMediaItemSchema = z.object({
  url: z.string().trim().min(1).max(512),
  altText: z.string().trim().max(240).optional(),
});

export const sellingFormatSchema = z.enum(['fixed_price', 'offer_enabled', 'auction_bid']);

export const createListingSchema = z.object({
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().min(20).max(4000),
  categorySlug: z.string().trim().min(2).max(80),
  districtCode: z.string().trim().min(2).max(64),
  pickupPointCode: z.string().trim().min(2).max(64).optional(),
  condition: listingConditionSchema,
  listingType: sellingFormatSchema.default('fixed_price'),
  priceNgwee: z.number().int().min(100).max(50_000_000_00),
  startingBidNgwee: z.number().int().min(100).max(50_000_000_00).optional(),
  bidIncrementNgwee: z.number().int().min(100).max(1_000_000_00).default(5000).optional(),
  auctionDurationHours: z.number().int().min(1).max(336).optional(),
  minOfferNgwee: z.number().int().min(100).max(50_000_000_00).optional(),
  quantityAvailable: z.number().int().min(1).max(10_000).default(1),
  knownDefects: z.string().trim().max(1000).optional(),
  warrantyTerms: z.string().trim().max(240).optional(),
  returnTerms: z.string().trim().max(240).optional(),
  imageUrl: z.string().trim().max(512).optional(),
  imageAlt: z.string().trim().max(240).optional(),
  media: z.array(listingMediaItemSchema).max(6).optional(),
  inspectionEligible: z.boolean().optional(),
});

export const updateListingSchema = z.object({
  title: z.string().trim().min(5).max(180).optional(),
  description: z.string().trim().min(20).max(4000).optional(),
  categorySlug: z.string().trim().min(2).max(80).optional(),
  districtCode: z.string().trim().min(2).max(64).optional(),
  pickupPointCode: z.string().trim().min(2).max(64).nullable().optional(),
  condition: listingConditionSchema.optional(),
  listingType: sellingFormatSchema.optional(),
  priceNgwee: z.number().int().min(100).max(50_000_000_00).optional(),
  startingBidNgwee: z.number().int().min(100).max(50_000_000_00).nullable().optional(),
  bidIncrementNgwee: z.number().int().min(100).max(1_000_000_00).optional(),
  auctionDurationHours: z.number().int().min(1).max(336).optional(),
  minOfferNgwee: z.number().int().min(100).max(50_000_000_00).nullable().optional(),
  quantityAvailable: z.number().int().min(0).max(10_000).optional(),
  knownDefects: z.string().trim().max(1000).nullable().optional(),
  warrantyTerms: z.string().trim().max(240).nullable().optional(),
  returnTerms: z.string().trim().max(240).nullable().optional(),
  inspectionEligible: z.boolean().optional(),
  status: z.enum(['draft', 'submitted', 'active', 'out_of_stock', 'removed']).optional(),
  imageUrl: z.string().trim().max(512).optional(),
  imageAlt: z.string().trim().max(240).optional(),
  media: z.array(listingMediaItemSchema).max(6).optional(),
});

export const createCategorySchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  isRegulated: z.boolean().default(false),
  checkoutEnabled: z.boolean().default(true),
  requiresInspectionEligible: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).default(100),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createPickupPointSchema = z.object({
  districtCode: z.string().trim().min(2).max(64),
  code: z.string().trim().min(2).max(64),
  name: z.string().trim().min(3).max(160),
  operatorNote: z.string().trim().max(240).optional(),
  addressSummary: z.string().trim().min(5).max(240),
  operatingHours: z.string().trim().max(160).optional(),
  supportsInspection: z.boolean().default(true),
  lon: z.number().min(-180).max(180).optional(),
  lat: z.number().min(-90).max(90).optional(),
});

export const updatePickupPointSchema = createPickupPointSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const feePreviewQuerySchema = z.object({
  itemPriceNgwee: z.coerce.number().int().min(0).max(50_000_000_00),
  deliveryFeeNgwee: z.coerce.number().int().min(0).max(5_000_000_00).default(0),
});

// ============================================================================
// M2 — SecureTrade Onboarding, Vault, KYB, Review, Appeals & Risk Schemas
// ============================================================================
export const startVerificationCaseSchema = z.object({
  caseType: z.enum(['individual_kyc', 'individual_seller', 'business_kyb']).default('individual_kyc'),
});

export const requestOtpSchema = z.object({
  caseId: z.string().uuid().optional(),
  phone: zambianPhoneSchema.optional(),
});

export const verifyOtpSchema = z.object({
  challengeId: z.string().uuid(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP code.'),
});

export const simOwnershipMatchSchema = z.object({
  caseId: z.string().uuid().optional(),
  declaredSubscriberName: z.string().trim().min(3).max(160),
  mnoNetwork: z.enum(['MTN', 'AIRTEL', 'ZAMTEL']),
});

export const submitVaultDocumentSchema = z.object({
  caseId: z.string().uuid().optional(),
  organisationId: z.string().uuid().optional(),
  documentType: z.enum([
    'nrc_front',
    'nrc_back',
    'passport',
    'selfie_supervised',
    'pacra_certificate',
    'tpin_certificate',
    'payout_account_proof',
  ]),
  documentNumber: z.string().trim().min(4).max(64),
  issuingCountry: z.string().trim().min(2).max(64).default('ZM'),
  holderLegalName: z.string().trim().min(3).max(160),
  syntheticPayloadNote: z
    .string()
    .trim()
    .min(5)
    .max(500)
    .default('[SYNTHETIC DEV DATA] Placeholder verification payload'),
});

export const submitCaseForReviewSchema = z.object({
  caseId: z.string().uuid().optional(),
});

export const createOrganisationKybSchema = z.object({
  legalName: z.string().trim().min(3).max(180),
  tradingName: z.string().trim().min(2).max(160),
  registrationNumber: z.string().trim().min(4).max(64),
  taxNumber: z.string().trim().min(4).max(64).optional().or(z.literal('')),
  businessType: z.enum(['sole_proprietor', 'limited_company', 'cooperative', 'partnership']),
  districtCode: z.string().trim().min(2).max(64),
});

export const jitVaultAccessSchema = z.object({
  reason: z.string().trim().min(8, 'Provide a documented review reason (min 8 chars).').max(300),
});

export const kycCaseDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject', 'request_reverification']),
  reason: z.string().trim().min(8, 'Decision reason is required (min 8 chars).').max(500),
  grantSellerRole: z.boolean().default(false),
});

export const submitAppealSchema = z.object({
  caseId: z.string().uuid(),
  appealReason: z.string().trim().min(12, 'Please explain why you are appealing this decision.').max(1000),
});

export const adjudicateAppealSchema = z.object({
  decision: z.enum(['upheld', 'overturned']),
  reason: z.string().trim().min(8, 'Appeal adjudication reason is required.').max(600),
});

export const resolveRiskAlertSchema = z.object({
  status: z.enum(['investigating', 'cleared', 'hold_placed']),
  resolutionNote: z.string().trim().min(8, 'Resolution note is required.').max(500),
});

// ============================================================================
// Password Reset / Change & Admin User Management Schemas
// ============================================================================
const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128)
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/\d/, 'Password must include a number');

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your registered phone number or email.').max(255),
});

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(3).max(255),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: strongPasswordSchema,
});

export const adminUpdateUserStatusSchema = z.object({
  accountStatus: z.enum(['applicant', 'active', 'restricted', 'suspended']),
  reason: z.string().trim().min(6, 'Provide a brief audit reason.').max(400),
});

export const adminUpdateUserRoleSchema = z.object({
  roleCode: z.string().trim().min(2).max(64),
  action: z.enum(['grant', 'revoke']),
  reason: z.string().trim().min(6, 'Provide a brief audit reason.').max(400),
});

// ============================================================================
// M3 — Commerce Orders & Purchase History Schemas
// ============================================================================
export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        listingId: z.string().uuid(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1, 'Select at least one item to order.')
    .max(20),
  fulfilmentMethod: z
    .enum(['pickup_inspection', 'local_courier', 'arranged_collection'])
    .default('pickup_inspection'),
  deliveryDistrictCode: z.enum(['SOLWEZI', 'MANYAMA', 'KALUMBILA']).optional(),
  paymentMethod: z
    .enum([
      'pay_at_collection',
      'mtn_momo',
      'airtel_money',
      'zamtel_kwacha',
      'visa_mastercard',
      'bank_transfer_ddacc',
      'sandbox_mtn_momo',
      'sandbox_airtel_money',
      'sandbox_zamtel_kwacha',
      'sandbox_card',
    ])
    .default('pay_at_collection'),
  payerPhone: zambianPhoneSchema.optional(),
  buyerNote: z.string().trim().max(400).optional(),
});

export const orderFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(4, 'Share a short review comment.').max(600),
});

export const orderReturnRequestSchema = z.object({
  reason: z.string().trim().min(10, 'Describe the issue or return reason (min 10 characters).').max(600),
});

// ============================================================================
// M3.1 — Auction Bidding & Make an Offer Schemas
// ============================================================================
export const placeBidSchema = z.object({
  amountNgwee: z.number().int().min(100).max(50_000_000_00),
});

export const createOfferSchema = z.object({
  offerAmountNgwee: z.number().int().min(100).max(50_000_000_00),
  quantity: z.number().int().min(1).max(100).default(1),
  buyerMessage: z.string().trim().max(400).optional(),
});

export const respondOfferSchema = z.object({
  action: z.enum(['accept', 'counter', 'decline']),
  counterAmountNgwee: z.number().int().min(100).max(50_000_000_00).optional(),
  sellerNote: z.string().trim().max(400).optional(),
});

// ============================================================================
// M4 & M5 — Messaging, Collection Desk, Disputes & Maker-Checker Schemas
// ============================================================================
export const sendMessageSchema = z.object({
  listingId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
  recipientId: z.string().uuid(),
  body: z.string().trim().min(2, 'Message cannot be empty.').max(1500),
});

export const flagMessageSchema = z.object({
  reason: z.string().trim().min(6, 'Provide a brief reason for flagging.').max(240),
});

export const sellerFulfilmentUpdateSchema = z.object({
  status: z.enum(['ready_for_pickup', 'in_transit', 'delivered']),
  trackingNote: z.string().trim().min(5).max(240).optional(),
});

export const deskHandoverSchema = z.object({
  handoverCode: z.string().trim().min(4).max(16),
  inspectionOutcome: z.enum(['passed', 'failed_mismatch', 'damaged']),
  serialNumberChecked: z.string().trim().max(120).optional(),
  notes: z.string().trim().min(6, 'Inspection notes are required.').max(600),
});

export const openDisputeSchema = z.object({
  category: z.enum([
    'item_not_received',
    'not_as_described',
    'damaged_in_transit',
    'handover_discrepancy',
    'other',
  ]),
  description: z.string().trim().min(12, 'Describe the dispute evidence (min 12 characters).').max(1500),
});

export const resolveDisputeSchema = z.object({
  status: z.enum(['resolved_buyer_refund', 'resolved_seller_release', 'closed']),
  resolutionNote: z.string().trim().min(8, 'Resolution note is required.').max(600),
});

export const createSettlementProposalSchema = z.object({
  proposalType: z.enum(['seller_settlement', 'buyer_refund']),
  proposerNote: z.string().trim().min(6, 'Provide reconciliation reference/note.').max(500),
});

export const approveSettlementProposalSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  approverNote: z.string().trim().min(6, 'Checker approval/rejection note is required.').max(500),
});

// ============================================================================
// Real Estate & Land Module Schemas
// ============================================================================
export const propertyTransactionTypeSchema = z.enum(['for_sale', 'for_rent', 'lease_commercial']);
export const propertyTypeSchema = z.enum([
  'bedsitter',
  'house',
  'apartment',
  'residential_plot',
  'commercial_land',
  'farm_smallholding',
  'commercial_building',
  'boarding_house',
]);
export const propertyTenureTypeSchema = z.enum([
  'certificate_of_title',
  'council_offer_letter',
  'traditional_customary',
  'leasehold',
  'not_applicable',
]);

export const createPropertySchema = z.object({
  title: z.string().trim().min(6).max(180),
  description: z.string().trim().min(20).max(4000),
  districtCode: z.string().trim().min(2).max(64),
  suburbArea: z.string().trim().min(2).max(140),
  transactionType: propertyTransactionTypeSchema,
  propertyType: propertyTypeSchema,
  tenureType: propertyTenureTypeSchema.default('certificate_of_title'),
  priceNgwee: z.number().int().min(1000).max(5_000_000_000_00),
  pricePeriod: z.enum(['total', 'per_month', 'per_year']).default('total'),
  depositNgwee: z.number().int().min(0).max(500_000_000_00).optional(),
  bedrooms: z.number().int().min(0).max(50).nullable().optional(),
  bathrooms: z.number().int().min(0).max(50).nullable().optional(),
  areaSqm: z.number().min(0).max(10_000_000).nullable().optional(),
  areaHectares: z.number().min(0).max(100_000).nullable().optional(),
  furnished: z.boolean().default(false),
  hasBorehole: z.boolean().default(false),
  hasSolarBackup: z.boolean().default(false),
  hasWallFence: z.boolean().default(false),
  imageUrls: z.array(z.string().trim().min(1).max(512)).max(6).default([]),
});

export const updatePropertySchema = createPropertySchema.partial().extend({
  status: z.enum(['active', 'under_offer', 'rented', 'sold', 'archived']).optional(),
});

export const createPropertyInquirySchema = z.object({
  inquiryType: z.enum(['viewing_request', 'purchase_offer', 'rental_application']),
  proposedAmountNgwee: z.number().int().min(1000).max(5_000_000_000_00).optional(),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  leaseMonths: z.number().int().min(1).max(120).optional(),
  message: z.string().trim().min(8, 'Include a short message (min 8 characters).').max(1000),
});

export const respondPropertyInquirySchema = z.object({
  decision: z.enum(['accepted', 'declined', 'completed']),
  ownerResponse: z.string().trim().min(4).max(500),
});

// ============================================================================
// Admin Site Configuration & Branding Schema
// ============================================================================
const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Enter a valid 6-digit hex color (e.g. #198A00).');

export const updateSiteConfigSchema = z.object({
  brandName: z.string().trim().min(2).max(60).optional(),
  brandPrimaryWord: z.string().trim().min(1).max(30).optional(),
  brandAccentWord: z.string().trim().max(30).optional(),
  tagline: z.string().trim().min(2).max(140).optional(),
  heroAnnouncement: z.string().trim().max(260).optional(),
  supportEmail: z.string().trim().email('Enter a valid support email.').max(160).optional(),
  supportPhone: z.string().trim().min(6).max(40).optional(),
  primaryColorHex: hexColorSchema.optional(),
  accentColorHex: hexColorSchema.optional(),
  highlightColorHex: hexColorSchema.optional(),
  enableRealEstate: z.boolean().optional(),
  enableAuctions: z.boolean().optional(),
  enableMakeOffer: z.boolean().optional(),
  enableVideoTours: z.boolean().optional(),
  enableMobileInstallPrompt: z.boolean().optional(),
  defaultLowDataMode: z.boolean().optional(),
  defaultCommissionBps: z.number().int().min(0).max(2000).optional(),
  collectionDeskName: z.string().trim().min(4).max(140).optional(),
  complianceNotice: z.string().trim().min(10).max(600).optional(),
});

// ============================================================================
// Local Services & Trades Schemas
// ============================================================================
export const serviceCategorySchema = z.enum([
  'maids_cleaning',
  'carpentry',
  'welding_fabrication',
  'plumbing',
  'electrical_solar',
  'painting_tiling',
  'mechanics_auto',
  'landscaping_gardening',
  'tutoring_training',
  'catering_events',
  'transport_moving',
  'security_fencing',
  'other',
]);

export const servicePricingModelSchema = z.enum([
  'fixed_job',
  'per_hour',
  'per_day',
  'per_month',
  'quote_on_site',
]);

export const createServiceSchema = z.object({
  title: z.string().trim().min(6).max(180),
  description: z.string().trim().min(20).max(4000),
  districtCode: z.string().trim().min(2).max(64),
  suburbArea: z.string().trim().min(2).max(140),
  serviceCategory: serviceCategorySchema,
  pricingModel: servicePricingModelSchema.default('fixed_job'),
  rateNgwee: z.number().int().min(1000).max(500_000_000_00),
  experienceYears: z.number().int().min(0).max(60).default(1),
  availabilityNote: z.string().trim().min(3).max(160).default('Mon–Sat, 07:30–17:30'),
  backgroundChecked: z.boolean().default(true),
  toolsIncluded: z.boolean().default(true),
  imageUrls: z.array(z.string().trim().min(1).max(512)).max(8).default([]),
});

export const updateServiceSchema = createServiceSchema.partial().extend({
  status: z.enum(['active', 'paused', 'archived']).optional(),
});

export const createServiceBookingSchema = z.object({
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  locationArea: z.string().trim().min(3).max(160),
  proposedBudgetNgwee: z.number().int().min(1000).max(500_000_000_00),
  jobDetails: z.string().trim().min(10, 'Describe the work needed (min 10 characters).').max(1000),
});

export const respondServiceBookingSchema = z.object({
  decision: z.enum(['accepted', 'declined', 'completed']),
  providerResponse: z.string().trim().min(4).max(500),
});

// ============================================================================
// Configurable Category / Value Commission Rules Schemas
// ============================================================================
export const commissionRuleScopeSchema = z.enum(['marketplace', 'real_estate', 'services', 'all']);

export const createCommissionRuleSchema = z.object({
  name: z.string().trim().min(3).max(120),
  scope: commissionRuleScopeSchema,
  categoryCode: z.string().trim().max(64).nullable().optional(),
  minValueNgwee: z.number().int().min(0).default(0),
  maxValueNgwee: z.number().int().min(0).nullable().optional(),
  commissionBps: z.number().int().min(0).max(5000),
  flatFeeNgwee: z.number().int().min(0).max(50_000_000_00).default(0),
  priority: z.number().int().min(1).max(1000).default(100),
  isActive: z.boolean().default(true),
});

export const updateCommissionRuleSchema = createCommissionRuleSchema.partial();

// ============================================================================
// Saved Searches & AI Assistant Schemas
// ============================================================================
export const createSavedSearchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  scope: z.enum(['marketplace', 'real_estate', 'services']).default('marketplace'),
  queryText: z.string().trim().max(160).optional(),
  categoryCode: z.string().trim().max(64).optional(),
  districtCode: z.string().trim().max(32).optional(),
  minPriceNgwee: z.number().int().min(0).optional(),
  maxPriceNgwee: z.number().int().min(0).optional(),
  notifyEnabled: z.boolean().default(true),
});

export const updateSavedSearchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  notifyEnabled: z.boolean().optional(),
});

export const aiSearchSchema = z.object({
  prompt: z.string().trim().min(2, 'Enter a search question or phrase.').max(300),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(1, 'Type a message.').max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(600),
      })
    )
    .max(10)
    .default([]),
});

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  correlationId?: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code: string;
  correlationId?: string;
  details?: Record<string, unknown>;
}
