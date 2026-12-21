import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from '../db.js';
import { hashPassword } from '../security/password.js';
import { seedBulkMarketplaceListings } from './seedCatalogBulk.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedSqlPath = path.resolve(__dirname, '../../../../database/seeds/synthetic_seed.sql');

async function seedSyntheticData() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run synthetic development seed in NODE_ENV=production.');
  }

  const baseSql = fs.readFileSync(seedSqlPath, 'utf8');
  await pool.query(baseSql);
  console.log('[seed] base reference & geography data upserted');

  const devPasswordHash = await hashPassword('ZamBidDev2026!');

  await withTransaction(async (client) => {
    const solweziRes = await client.query<{ id: string }>(`SELECT id FROM districts WHERE code = 'SOLWEZI'`);
    const manyamaRes = await client.query<{ id: string }>(`SELECT id FROM districts WHERE code = 'MANYAMA'`);
    const kalumbilaRes = await client.query<{ id: string }>(`SELECT id FROM districts WHERE code = 'KALUMBILA'`);
    const zachiRes = await client.query<{ id: string }>(
      `SELECT id FROM pickup_points WHERE code = 'SOLWEZI-ZACHI-01'`
    );

    const solweziId = solweziRes.rows[0]!.id;
    const manyamaId = manyamaRes.rows[0]!.id;
    const kalumbilaId = kalumbilaRes.rows[0]!.id;
    const zachiId = zachiRes.rows[0]!.id;

    // 1. Synthetic Applicant (Unverified — cannot trade)
    const applicantRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
       VALUES ('applicant@synthetic.zambid.local', '+260970000101', $1, 'applicant', 'draft', TRUE)
       ON CONFLICT (phone_e164) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [devPasswordHash]
    );
    const applicantId = applicantRes.rows[0]!.id;

    await client.query(
      `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
       VALUES ($1, 'Mutale Banda', 'Mutale Banda', '1995-04-12', $2)
       ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, display_name = EXCLUDED.display_name, updated_at = NOW()`,
      [applicantId, solweziId]
    );
    await client.query(
      `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'applicant') ON CONFLICT DO NOTHING`,
      [applicantId]
    );

    // 2. Synthetic Partially Verified Account (OTP verified ONLY, SIM ownership pending — MUST FAIL CLOSED)
    const partialRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
       VALUES ('partial@synthetic.zambid.local', '+260970000102', $1, 'active', 'phone_control_verified', TRUE)
       ON CONFLICT (phone_e164) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [devPasswordHash]
    );
    const partialId = partialRes.rows[0]!.id;

    await client.query(
      `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
       VALUES ($1, 'Mwansa Phiri', 'Mwansa Phiri', '1992-07-18', $2)
       ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, display_name = EXCLUDED.display_name, updated_at = NOW()`,
      [partialId, solweziId]
    );
    await client.query(
      `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'verified_individual_seller') ON CONFLICT DO NOTHING`,
      [partialId]
    );

    const partialCaseRes = await client.query<{ id: string }>(
      `SELECT id FROM verification_cases WHERE user_id = $1 LIMIT 1`,
      [partialId]
    );
    const partialCaseId =
      partialCaseRes.rows[0]?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO verification_cases (user_id, case_type, status, is_sandbox)
           VALUES ($1, 'individual_seller', 'phone_control_verified', TRUE)
           RETURNING id`,
          [partialId]
        )
      ).rows[0]!.id;

    for (const [checkType, status, method] of [
      ['age_18_plus', 'passed', 'synthetic_seed'],
      ['phone_control_otp', 'passed', 'synthetic_otp_sandbox'],
      ['sim_ownership_match', 'pending', 'awaiting_mno_match'],
      ['identity_document', 'pending', 'not_started'],
      ['liveness_or_supervised_review', 'pending', 'not_started'],
      ['duplicate_identity_check', 'pending', 'not_started'],
      ['payout_account_ownership', 'pending', 'not_started'],
    ] as const) {
      await client.query(
        `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at)
         VALUES ($1, $2, $3, $4, TRUE, $5)
         ON CONFLICT (case_id, check_type) DO NOTHING`,
        [partialCaseId, checkType, status, method, status === 'passed' ? new Date() : null]
      );
    }

    // 3. Synthetic Verified Individual Seller (Sandbox-only fully passed checks)
    const sellerRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
       VALUES ('seller@synthetic.zambid.local', '+260970000103', $1, 'active', 'verified_active', TRUE)
       ON CONFLICT (phone_e164) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [devPasswordHash]
    );
    const sellerId = sellerRes.rows[0]!.id;

    await client.query(
      `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
       VALUES ($1, 'Chileshe Mulenga', 'Solwezi Tech & Goods', '1989-10-24', $2)
       ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, display_name = EXCLUDED.display_name, updated_at = NOW()`,
      [sellerId, solweziId]
    );
    await client.query(
      `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'verified_individual_seller') ON CONFLICT DO NOTHING`,
      [sellerId]
    );

    const sellerCaseRes = await client.query<{ id: string }>(
      `SELECT id FROM verification_cases WHERE user_id = $1 LIMIT 1`,
      [sellerId]
    );
    const sellerCaseId =
      sellerCaseRes.rows[0]?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO verification_cases (user_id, case_type, status, is_sandbox)
           VALUES ($1, 'individual_seller', 'verified_active', TRUE)
           RETURNING id`,
          [sellerId]
        )
      ).rows[0]!.id;

    for (const checkType of [
      'age_18_plus',
      'phone_control_otp',
      'sim_ownership_match',
      'identity_document',
      'liveness_or_supervised_review',
      'duplicate_identity_check',
      'payout_account_ownership',
    ] as const) {
      await client.query(
        `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at)
         VALUES ($1, $2, 'passed', 'synthetic_sandbox_fixture', TRUE, NOW())
         ON CONFLICT (case_id, check_type) DO NOTHING`,
        [sellerCaseId, checkType]
      );
    }

    // 3b. Operational Staff Accounts (Segregation-of-Duties & Review/Appeal/Risk Queues)
    const staffAccounts = [
      {
        email: 'reviewer@synthetic.zambid.local',
        phone: '+260970000201',
        legalName: 'Kabwe Tembo',
        displayName: 'KYC Reviewer Operations',
        roleCode: 'kyc_reviewer',
      },
      {
        email: 'appeals@synthetic.zambid.local',
        phone: '+260970000202',
        legalName: 'Lombe Chisenga',
        displayName: 'Appeals Officer Operations',
        roleCode: 'appeals_officer',
      },
      {
        email: 'risk@synthetic.zambid.local',
        phone: '+260970000203',
        legalName: 'Bwalya Mumba',
        displayName: 'Risk Analyst Operations',
        roleCode: 'risk_analyst',
      },
    ] as const;

    for (const staff of staffAccounts) {
      const staffRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
         VALUES ($1, $2, $3, 'active', 'verified_active', FALSE)
         ON CONFLICT (phone_e164) DO UPDATE SET is_synthetic = FALSE, updated_at = NOW()
         RETURNING id`,
        [staff.email, staff.phone, devPasswordHash]
      );
      const staffId = staffRes.rows[0]!.id;

      await client.query(
        `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
         VALUES ($1, $2, $3, '1988-03-15', $4)
         ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, display_name = EXCLUDED.display_name, updated_at = NOW()`,
        [staffId, staff.legalName, staff.displayName, solweziId]
      );
      await client.query(
        `INSERT INTO user_roles (user_id, role_code) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [staffId, staff.roleCode]
      );
    }

    // 3c. Local Development Superuser Account (Full Admin, Ops & Verified Seller privileges; non-production only)
    const adminPasswordHash = await hashPassword('ZamBidAdmin2026!');
    const adminRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, phone_e164, password_hash, account_status, verification_status, is_synthetic)
       VALUES ('admin@zambid.local', '+260970000001', $1, 'active', 'verified_active', FALSE)
       ON CONFLICT (phone_e164) DO UPDATE SET password_hash = EXCLUDED.password_hash, account_status = 'active', verification_status = 'verified_active', updated_at = NOW()
       RETURNING id`,
      [adminPasswordHash]
    );
    const adminId = adminRes.rows[0]!.id;

    await client.query(
      `INSERT INTO user_profiles (user_id, legal_name, display_name, date_of_birth, district_id)
       VALUES ($1, 'ZamBid Platform Superadmin', 'ZamBid Admin', '1986-01-15', $2)
       ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, display_name = EXCLUDED.display_name, updated_at = NOW()`,
      [adminId, solweziId]
    );

    for (const roleCode of [
      'superadmin',
      'config_admin',
      'moderator',
      'kyc_reviewer',
      'appeals_officer',
      'risk_analyst',
      'verified_individual_seller',
    ] as const) {
      await client.query(
        `INSERT INTO user_roles (user_id, role_code) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [adminId, roleCode]
      );
    }

    const adminCaseRes = await client.query<{ id: string }>(
      `SELECT id FROM verification_cases WHERE user_id = $1 LIMIT 1`,
      [adminId]
    );
    const adminCaseId =
      adminCaseRes.rows[0]?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO verification_cases (user_id, case_type, status, is_sandbox)
           VALUES ($1, 'individual_seller', 'verified_active', FALSE)
           RETURNING id`,
          [adminId]
        )
      ).rows[0]!.id;

    for (const checkType of [
      'age_18_plus',
      'phone_control_otp',
      'sim_ownership_match',
      'identity_document',
      'liveness_or_supervised_review',
      'duplicate_identity_check',
      'payout_account_ownership',
    ] as const) {
      await client.query(
        `INSERT INTO verification_checks (case_id, check_type, status, method, is_sandbox, verified_at)
         VALUES ($1, $2, 'passed', 'local_admin_bootstrap', FALSE, NOW())
         ON CONFLICT (case_id, check_type) DO NOTHING`,
        [adminCaseId, checkType]
      );
    }

    // 4. Seeded Marketplace Catalogue Listings (Full CRUD enabled; studio product photography attached)
    const sampleListings = [
      {
        slug: 'synthetic-business-laptop-i5-solwezi',
        title: 'Business Laptop 14" Core i5 16GB RAM',
        description:
          'Verified pre-owned 14-inch business laptop with Intel Core i5 processor, 16GB RAM, and 512GB NVMe SSD. Available for supervised hardware inspection at the Solwezi SecureTrade counter. Includes original charger and 7-day hardware check window.',
        categorySlug: 'electronics',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'used_good',
        priceNgwee: 450_000, // K4,500
        quantity: 2,
        defects: 'Minor cosmetic scuff on lid; battery holds ~4 hours.',
        warranty: '7-day seller hardware inspection guarantee',
        returns: 'Eligible for return if hardware fails inspection at collection',
        inspectionEligible: true,
        imageUrl: '/images/listings/business-laptop-i5.jpg',
        imageAlt: '14-inch matte black Core i5 business laptop with power adapter',
      },
      {
        slug: 'synthetic-three-seater-sofa-kalumbila',
        title: 'Three-Seater Fabric Sofa — Warm Grey',
        description:
          'Gently used three-seater living room sofa upholstered in durable warm-grey woven fabric with solid natural timber legs. Located in Kalumbila District and ready for local courier or arranged pickup.',
        categorySlug: 'home-living',
        districtId: kalumbilaId,
        pickupPointId: null,
        condition: 'like_new',
        priceNgwee: 380_000, // K3,800
        quantity: 1,
        defects: 'None declared.',
        warranty: 'As inspected at handover',
        returns: 'Returns accepted for material misdescription',
        inspectionEligible: false,
        imageUrl: '/images/listings/three-seater-sofa.jpg',
        imageAlt: 'Contemporary warm-grey three-seater woven fabric sofa',
      },
      {
        slug: 'synthetic-5kva-hybrid-solar-inverter-solwezi',
        title: '5kVA Hybrid Solar Inverter 48V MPPT',
        description:
          'Brand-new 5kVA hybrid solar inverter with built-in 48V MPPT charge controller, ideal for Solwezi homes, retail shops, and small offices. Eligible for serial-number verification at the Solwezi collection desk.',
        categorySlug: 'solar-energy',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'new',
        priceNgwee: 1_250_000, // K12,500
        quantity: 3,
        defects: 'None — factory sealed box.',
        warranty: '12-month manufacturer warranty',
        returns: '14-day unopened return policy',
        inspectionEligible: true,
        imageUrl: '/images/listings/solar-inverter-5kva.jpg',
        imageAlt: 'Wall-mounted 5kVA hybrid solar inverter with LCD status display',
      },
      {
        slug: 'synthetic-fresh-farm-eggs-tray-manyama',
        title: 'Fresh Farm Eggs — Tray of 30',
        description:
          'Farm-fresh brown eggs harvested daily from North-Western Province poultry farms in Manyama. Packed in clean 30-egg pulp trays for same-day local collection or corridor delivery.',
        categorySlug: 'agriculture',
        districtId: manyamaId,
        pickupPointId: null,
        condition: 'new',
        priceNgwee: 8_500, // K85
        quantity: 25,
        defects: 'Perishable item — inspect at handover.',
        warranty: 'Freshness checked at collection',
        returns: 'Perishable goods inspected at handover; damaged trays replaced',
        inspectionEligible: false,
        imageUrl: '/images/listings/farm-eggs-tray.jpg',
        imageAlt: 'Tray of 30 fresh brown farm eggs',
      },
      {
        slug: 'synthetic-cordless-drill-kit-18v-solwezi',
        title: '18V Brushless Cordless Drill & Bit Set',
        description:
          'Heavy-duty 18V brushless cordless drill kit supplied with two lithium-ion battery packs, fast charger, multi-material drill bit set, and rugged carry case. Built for Solwezi and Kalumbila contractors.',
        categorySlug: 'hardware-tools',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'new',
        priceNgwee: 165_000, // K1,650
        quantity: 5,
        defects: 'None.',
        warranty: '6-month local merchant warranty',
        returns: '7-day return in unused condition',
        inspectionEligible: true,
        imageUrl: '/images/listings/cordless-drill-kit.jpg',
        imageAlt: '18V brushless cordless drill with two batteries, charger, and bit set',
      },
      {
        slug: 'synthetic-timber-study-desk-manyama',
        title: 'Solid Timber Study & Office Desk',
        description:
          'Locally crafted solid African hardwood study and office desk featuring a smooth satin finish and built-in side drawer. Suitable for students and home offices across Manyama and Solwezi.',
        categorySlug: 'education',
        districtId: manyamaId,
        pickupPointId: zachiId,
        condition: 'new',
        listingType: 'offer_enabled' as const,
        priceNgwee: 120_000, // K1,200
        startingBidNgwee: null,
        currentBidNgwee: null,
        minOfferNgwee: 95_000,
        quantity: 4,
        defects: 'Natural wood grain variation.',
        warranty: '30-day workmanship guarantee',
        returns: 'Inspect before dispatch or at collection',
        inspectionEligible: false,
        imageUrl: '/images/listings/timber-study-desk.jpg',
        imageAlt: 'Handcrafted solid timber study and office desk with side drawer',
      },
      {
        slug: 'flagship-5g-smartphone-256gb-solwezi',
        title: 'Flagship 5G Smartphone 256GB — Graphite Titanium',
        description:
          'Unlocked 256GB 5G flagship smartphone in pristine condition with 96% battery health, original fast charger, and protective case. Available for IMEI and screen inspection at Zachi Computer Centre, Solwezi.',
        categorySlug: 'electronics',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'like_new',
        listingType: 'auction_bid' as const,
        priceNgwee: 980_000, // K9,800 Buy It Now reference
        startingBidNgwee: 650_000, // K6,500 starting bid
        currentBidNgwee: 720_000, // K7,200 current bid
        minOfferNgwee: null,
        quantity: 1,
        defects: 'None — immaculate screen and frame.',
        warranty: '14-day seller hardware check window',
        returns: 'Eligible for return if IMEI or hardware fails desk inspection',
        inspectionEligible: true,
        imageUrl: '/images/listings/smartphone-5g.jpg',
        imageAlt: 'Graphite titanium flagship 5G smartphone',
      },
      {
        slug: 'lifepo4-48v-100ah-solar-battery-solwezi',
        title: '48V 100Ah LiFePO4 Wall-Mounted Solar Battery (5.12kWh)',
        description:
          'Brand-new 5.12kWh lithium iron phosphate solar backup battery with built-in BMS, 6,000+ cycle life, and RS485/CAN inverter communication. Ideal companion for 5kVA hybrid inverters in Solwezi and Kalumbila.',
        categorySlug: 'solar-energy',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'new',
        listingType: 'offer_enabled' as const,
        priceNgwee: 1_850_000, // K18,500
        startingBidNgwee: null,
        currentBidNgwee: null,
        minOfferNgwee: 1_650_000,
        quantity: 4,
        defects: 'None — factory sealed.',
        warranty: '5-year manufacturer warranty',
        returns: '14-day unopened return policy',
        inspectionEligible: true,
        imageUrl: '/images/listings/lifepo4-battery-48v.jpg',
        imageAlt: 'Wall-mounted 48V 100Ah LiFePO4 solar backup battery pack',
      },
      {
        slug: 'steel-toe-leather-safety-boots-kalumbila',
        title: 'Full-Grain Leather Steel-Toe Mining & Site Safety Boots',
        description:
          'Heavy-duty tan full-grain leather safety boots with reinforced steel toe cap, oil-resistant lugged outsole, and breathable lining. Built for Kalumbila and Solwezi mine contractors and engineers (sizes 41–45).',
        categorySlug: 'fashion',
        districtId: kalumbilaId,
        pickupPointId: null,
        condition: 'new',
        listingType: 'fixed_price' as const,
        priceNgwee: 85_000, // K850
        startingBidNgwee: null,
        currentBidNgwee: null,
        minOfferNgwee: null,
        quantity: 12,
        defects: 'None.',
        warranty: '30-day sole & stitching guarantee',
        returns: 'Size exchange within 7 days unworn',
        inspectionEligible: false,
        imageUrl: '/images/listings/safety-work-boots.jpg',
        imageAlt: 'Tan full-grain leather steel-toe safety work boots',
      },
      {
        slug: 'smart-4k-led-tv-55inch-solwezi',
        title: '55" Ultra-Slim Frameless 4K Smart LED TV',
        description:
          'Frameless 55-inch 4K UHD Smart LED television with HDR10, built-in Wi-Fi, 3× HDMI ports, and wall-mount bracket included. Power-on display test available at the Solwezi SecureTrade counter.',
        categorySlug: 'electronics',
        districtId: solweziId,
        pickupPointId: zachiId,
        condition: 'new',
        listingType: 'auction_bid' as const,
        priceNgwee: 790_000, // K7,900
        startingBidNgwee: 550_000, // K5,500
        currentBidNgwee: 610_000, // K6,100
        minOfferNgwee: null,
        quantity: 2,
        defects: 'None — sealed box.',
        warranty: '12-month local warranty',
        returns: 'Inspect display at collection desk',
        inspectionEligible: true,
        imageUrl: '/images/listings/smart-tv-55inch.jpg',
        imageAlt: '55-inch frameless 4K Smart LED television',
      },
      {
        slug: 'contractor-drill-and-battery-bundle-kalumbila',
        title: 'Pro Contractor 18V Drill & Spare Battery Bundle (Make an Offer)',
        description:
          'Complete contractor workshop bundle including 18V brushless impact drill, dual 5.0Ah lithium batteries, rapid charger, and 32-piece bit kit. Bulk contractor offers welcome.',
        categorySlug: 'hardware-tools',
        districtId: kalumbilaId,
        pickupPointId: zachiId,
        condition: 'new',
        listingType: 'offer_enabled' as const,
        priceNgwee: 225_000, // K2,250
        startingBidNgwee: null,
        currentBidNgwee: null,
        minOfferNgwee: 190_000,
        quantity: 6,
        defects: 'None.',
        warranty: '6-month local merchant warranty',
        returns: '7-day unused return',
        inspectionEligible: true,
        imageUrl: '/images/listings/cordless-drill-kit.jpg',
        imageAlt: '18V contractor cordless drill and dual battery bundle',
      },
      {
        slug: 'executive-laptop-workstation-manyama',
        title: 'Executive 14" Business Workstation — Auction Lot',
        description:
          'Clean corporate-lease 14-inch Intel Core i5 workstation with 16GB RAM, backlit keyboard, and SSD. Timed auction closing in 72 hours — inspectable at Solwezi desk.',
        categorySlug: 'electronics',
        districtId: manyamaId,
        pickupPointId: zachiId,
        condition: 'used_good',
        listingType: 'auction_bid' as const,
        priceNgwee: 480_000,
        startingBidNgwee: 320_000,
        currentBidNgwee: 365_000,
        minOfferNgwee: null,
        quantity: 1,
        defects: 'Light keyboard shine; battery ~85% health.',
        warranty: '7-day inspection window',
        returns: 'Inspect before handover',
        inspectionEligible: true,
        imageUrl: '/images/listings/business-laptop-i5.jpg',
        imageAlt: '14-inch executive business laptop workstation',
      },
    ];

    for (const item of sampleListings) {
      const catRes = await client.query<{ id: string }>(`SELECT id FROM categories WHERE slug = $1`, [
        item.categorySlug,
      ]);
      const catId = catRes.rows[0]!.id;
      const lType = ('listingType' in item ? item.listingType : 'fixed_price') ?? 'fixed_price';
      const startBid = 'startingBidNgwee' in item ? item.startingBidNgwee : null;
      const currBid = 'currentBidNgwee' in item ? item.currentBidNgwee : null;
      const minOffer = 'minOfferNgwee' in item ? item.minOfferNgwee : null;
      const auctionEnds = lType === 'auction_bid' ? new Date(Date.now() + 72 * 60 * 60 * 1000) : null;

      const listingRes = await client.query<{ id: string }>(
        `INSERT INTO listings (
           seller_id, category_id, district_id, pickup_point_id, slug, title, description,
           condition, listing_type, status, price_ngwee, starting_bid_ngwee, current_bid_ngwee,
           bid_increment_ngwee, auction_ends_at, min_offer_ngwee, quantity_available,
           known_defects, warranty_terms, return_terms, inspection_eligible,
           protected_payment_eligible, is_synthetic, published_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'active',$10,$11,$12,5000,$13,$14,$15,$16,$17,$18,$19,TRUE,FALSE,NOW())
         ON CONFLICT (slug) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           listing_type = EXCLUDED.listing_type,
           starting_bid_ngwee = COALESCE(listings.starting_bid_ngwee, EXCLUDED.starting_bid_ngwee),
           current_bid_ngwee = COALESCE(listings.current_bid_ngwee, EXCLUDED.current_bid_ngwee),
           auction_ends_at = COALESCE(listings.auction_ends_at, EXCLUDED.auction_ends_at),
           min_offer_ngwee = COALESCE(listings.min_offer_ngwee, EXCLUDED.min_offer_ngwee),
           warranty_terms = EXCLUDED.warranty_terms,
           return_terms = EXCLUDED.return_terms,
           is_synthetic = FALSE,
           updated_at = NOW()
         RETURNING id`,
        [
          sellerId,
          catId,
          item.districtId,
          item.pickupPointId,
          item.slug,
          item.title,
          item.description,
          item.condition,
          lType,
          item.priceNgwee,
          startBid,
          currBid,
          auctionEnds,
          minOffer,
          item.quantity,
          item.defects,
          item.warranty,
          item.returns,
          item.inspectionEligible,
        ]
      );
      const listingId = listingRes.rows[0]!.id;

      const existingMedia = await client.query<{ id: string }>(
        `SELECT id FROM listing_media WHERE listing_id = $1 AND sort_order = 0 LIMIT 1`,
        [listingId]
      );
      if (existingMedia.rows[0]) {
        await client.query(
          `UPDATE listing_media SET url = $1, alt_text = $2, mime_type = 'image/jpeg' WHERE id = $3`,
          [item.imageUrl, item.imageAlt, existingMedia.rows[0].id]
        );
      } else {
        await client.query(
          `INSERT INTO listing_media (listing_id, url, alt_text, mime_type, sort_order, exif_stripped)
           VALUES ($1, $2, $3, 'image/jpeg', 0, TRUE)`,
          [listingId, item.imageUrl, item.imageAlt]
        );
      }
    }

    // 5. Seeded Current & Historical Purchase History Orders (Idempotent by order_number)
    const seededOrders = [
      {
        orderNumber: 'ZB-2026-10482',
        slug: 'synthetic-business-laptop-i5-solwezi',
        quantity: 1,
        fulfilmentMethod: 'pickup_inspection',
        status: 'ready_for_pickup',
        paymentStatus: 'pending_direct_settlement',
        deliveryFeeNgwee: 0,
        handoverCode: 'ZB-8492',
        trackingNote: 'Ready for supervised hardware inspection at Zachi Computer Centre, Solwezi.',
        daysAgo: 2,
        deliveredDaysAgo: null,
        rating: null,
        review: null,
      },
      {
        orderNumber: 'ZB-2026-10319',
        slug: 'synthetic-cordless-drill-kit-18v-solwezi',
        quantity: 1,
        fulfilmentMethod: 'local_courier',
        status: 'delivered',
        paymentStatus: 'paid_at_collection',
        deliveryFeeNgwee: 5_000,
        handoverCode: 'ZB-5174',
        trackingNote: 'Delivered to Solwezi CBD. Confirm receipt or leave seller feedback.',
        daysAgo: 14,
        deliveredDaysAgo: 12,
        rating: null,
        review: null,
      },
      {
        orderNumber: 'ZB-2026-09841',
        slug: 'synthetic-5kva-hybrid-solar-inverter-solwezi',
        quantity: 1,
        fulfilmentMethod: 'pickup_inspection',
        status: 'completed',
        paymentStatus: 'paid_at_collection',
        deliveryFeeNgwee: 0,
        handoverCode: 'ZB-3920',
        trackingNote: 'Serial number verified at Solwezi SecureTrade Desk and handover completed.',
        daysAgo: 62,
        deliveredDaysAgo: 60,
        rating: 5,
        review: 'Factory sealed unit, smooth inspection at Zachi Computer Centre desk.',
      },
      {
        orderNumber: 'ZB-2025-07410',
        slug: 'synthetic-timber-study-desk-manyama',
        quantity: 2,
        fulfilmentMethod: 'local_courier',
        status: 'completed',
        paymentStatus: 'paid_at_collection',
        deliveryFeeNgwee: 6_500,
        handoverCode: 'ZB-2019',
        trackingNote: 'Delivered across Manyama corridor and accepted in good condition.',
        daysAgo: 210,
        deliveredDaysAgo: 207,
        rating: 5,
        review: 'Solid hardwood build quality and punctual local delivery.',
      },
    ] as const;

    for (const ord of seededOrders) {
      const lRes = await client.query<{
        id: string;
        slug: string;
        title: string;
        condition: string;
        price_ngwee: string;
        district_id: string;
        pickup_point_id: string | null;
        image_url: string | null;
      }>(
        `SELECT l.id, l.slug, l.title, l.condition, l.price_ngwee::text, l.district_id, l.pickup_point_id,
                (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
         FROM listings l WHERE l.slug = $1 LIMIT 1`,
        [ord.slug]
      );
      const listing = lRes.rows[0];
      if (!listing) continue;

      const unitPrice = Number(listing.price_ngwee);
      const subtotal = unitPrice * ord.quantity;
      const commission = Math.round((subtotal * 400) / 10000);
      const sellerProceeds = subtotal - commission;
      const total = subtotal + ord.deliveryFeeNgwee;

      const placedAt = new Date(Date.now() - ord.daysAgo * 24 * 60 * 60 * 1000);
      const deliveredAt = ord.deliveredDaysAgo
        ? new Date(Date.now() - ord.deliveredDaysAgo * 24 * 60 * 60 * 1000)
        : null;

      const existingOrd = await client.query<{ id: string }>(
        `SELECT id FROM orders WHERE order_number = $1`,
        [ord.orderNumber]
      );
      if (existingOrd.rows[0]) continue;

      const insertedOrd = await client.query<{ id: string }>(
        `INSERT INTO orders (
           order_number, buyer_id, seller_id, district_id, pickup_point_id,
           fulfilment_method, status, payment_status,
           item_subtotal_ngwee, delivery_fee_ngwee, platform_commission_ngwee,
           seller_proceeds_ngwee, total_ngwee, handover_code, tracking_note,
           buyer_review_rating, buyer_review_comment, reviewed_at, placed_at, delivered_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         RETURNING id`,
        [
          ord.orderNumber,
          adminId,
          sellerId,
          listing.district_id,
          listing.pickup_point_id,
          ord.fulfilmentMethod,
          ord.status,
          ord.paymentStatus,
          subtotal,
          ord.deliveryFeeNgwee,
          commission,
          sellerProceeds,
          total,
          ord.handoverCode,
          ord.trackingNote,
          ord.rating,
          ord.review,
          ord.rating ? deliveredAt : null,
          placedAt,
          deliveredAt,
        ]
      );

      await client.query(
        `INSERT INTO order_items (
           order_id, listing_id, listing_slug, title_snapshot, image_url_snapshot,
           condition_snapshot, unit_price_ngwee, quantity, line_total_ngwee
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          insertedOrd.rows[0]!.id,
          listing.id,
          listing.slug,
          listing.title,
          listing.image_url,
          listing.condition,
          unitPrice,
          ord.quantity,
          subtotal,
        ]
      );
    }

    // 6. Seeded Real Estate & Land Listings (For Sale, For Rent, Plots, Farms & Commercial)
    const seededProperties = [
      {
        slug: 'executive-4bed-family-house-kimbale-solwezi',
        title: '4-Bedroom Executive Family House with Wall Fence & Borehole',
        description:
          'Modern 4-bedroom standalone house (2 en-suite) in Kimbale, Solwezi. Features a paved driveway, electric perimeter wall fence, solar inverter backup wiring, borehole with overhead tank, and clean Certificate of Title ready for Ministry of Lands transfer.',
        districtId: solweziId,
        suburbArea: 'Kimbale / Solwezi Urban',
        transactionType: 'for_sale',
        propertyType: 'house',
        tenureType: 'certificate_of_title',
        priceNgwee: 1_850_000_00, // K1,850,000
        pricePeriod: 'total',
        depositNgwee: null,
        bedrooms: 4,
        bathrooms: 3,
        areaSqm: 1200,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/modern-solwezi-house.jpg'],
      },
      {
        slug: 'furnished-2bed-executive-apartment-kalumbila',
        title: 'Furnished 2-Bedroom Executive Apartment — Kalumbila Town',
        description:
          'Move-in ready, fully furnished 2-bedroom apartment tailored for mine professionals and corporate tenants in Kalumbila. Includes backup solar power, borehole water, 24/7 gated security, and secure parking.',
        districtId: kalumbilaId,
        suburbArea: 'Kalumbila Town Estate',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 6_500_00, // K6,500 / month
        pricePeriod: 'per_month',
        depositNgwee: 6_500_00,
        bedrooms: 2,
        bathrooms: 2,
        areaSqm: 115,
        areaHectares: null,
        furnished: true,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/executive-apartment-kalumbila.jpg'],
      },
      {
        slug: 'titled-residential-plot-40x30-mushitala-solwezi',
        title: 'Titled 40m × 30m Serviced Residential Plot — Mushitala, Solwezi',
        description:
          'Surveyed 1,200 sqm residential plot on clean Certificate of Title in Mushitala, Solwezi. Graded gravel access road, ZESCO power line within 50 metres, beacons verified on site.',
        districtId: solweziId,
        suburbArea: 'Mushitala, Solwezi',
        transactionType: 'for_sale',
        propertyType: 'residential_plot',
        tenureType: 'certificate_of_title',
        priceNgwee: 145_000_00, // K145,000
        pricePeriod: 'total',
        depositNgwee: null,
        bedrooms: null,
        bathrooms: null,
        areaSqm: 1200,
        areaHectares: 0.12,
        furnished: false,
        hasBorehole: false,
        hasSolarBackup: false,
        hasWallFence: false,
        imageUrls: ['/images/properties/titled-residential-plot.jpg'],
      },
      {
        slug: '5-hectare-titled-farm-smallholding-manyama',
        title: '5-Hectare Fertile Farm & Smallholding Land — Manyama Corridor',
        description:
          'Productive 5-hectare agricultural land along the Solwezi–Manyama corridor, ideal for poultry, horticulture, or commercial smallholding. Council offer letter with survey diagram ready for title conversion.',
        districtId: manyamaId,
        suburbArea: 'Manyama Agricultural Belt',
        transactionType: 'for_sale',
        propertyType: 'farm_smallholding',
        tenureType: 'council_offer_letter',
        priceNgwee: 320_000_00, // K320,000
        pricePeriod: 'total',
        depositNgwee: null,
        bedrooms: null,
        bathrooms: null,
        areaSqm: 50000,
        areaHectares: 5.0,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: false,
        imageUrls: ['/images/properties/solwezi-rental-flats.jpg'],
      },
      {
        slug: 'commercial-retail-office-plaza-solwezi-cbd',
        title: 'Commercial Retail & Office Space for Lease — Solwezi CBD',
        description:
          'Prime ground- and first-floor commercial suites (180 sqm) in a modern glass-fronted plaza along Independence Avenue, Solwezi. Dedicated paved customer parking, standby power, and high foot traffic.',
        districtId: solweziId,
        suburbArea: 'Solwezi Central Business District',
        transactionType: 'lease_commercial',
        propertyType: 'commercial_building',
        tenureType: 'leasehold',
        priceNgwee: 24_000_00, // K24,000 / month
        pricePeriod: 'per_month',
        depositNgwee: 48_000_00,
        bedrooms: null,
        bathrooms: 2,
        areaSqm: 180,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/commercial-plaza-solwezi.jpg'],
      },

      // ---- BEDSITTERS / STUDIOS (Solwezi & Manyama: K1,000 – K2,200) ----
      {
        slug: 'modern-bedsitter-college-area-solwezi',
        title: 'Clean Modern Bedsitter — College Area, Solwezi (Medium-Cost)',
        description:
          'Newly tiled self-contained bedsitter located 5 minutes walk from Solwezi Trades Training Institute & Nursing College. Features private shower/toilet, kitchenette sink, prepaid ZESCO meter, borehole water, and secure wall fence.',
        districtId: solweziId,
        suburbArea: 'College, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'bedsitter',
        tenureType: 'not_applicable',
        priceNgwee: 1_400_00, // K1,400 / month
        pricePeriod: 'per_month',
        depositNgwee: 1_400_00,
        bedrooms: 0,
        bathrooms: 1,
        areaSqm: 28,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/modern-bedsitter-solwezi.jpg'],
      },
      {
        slug: 'affordable-self-contained-bedsitter-kyawama-solwezi',
        title: 'Self-Contained Bedsitter — Kyawama Suburb, Solwezi',
        description:
          'Neat, affordable bedsitter in Kyawama suburb with ceramic floor tiles, ceiling board, kitchenette unit, private bathroom, and easy access to public transport into Solwezi Town. Individual ZESCO meter and overhead water tank.',
        districtId: solweziId,
        suburbArea: 'Kyawama Suburb, Solwezi',
        transactionType: 'for_rent',
        propertyType: 'bedsitter',
        tenureType: 'not_applicable',
        priceNgwee: 1_000_00, // K1,000 / month
        pricePeriod: 'per_month',
        depositNgwee: 1_000_00,
        bedrooms: 0,
        bathrooms: 1,
        areaSqm: 24,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/bedsitter-kyawama.jpg'],
      },
      {
        slug: 'executive-town-cbd-bedsitter-solwezi',
        title: 'Executive Bedsitter in Town (High-Cost CBD) — Walk to Banks & Shops',
        description:
          'Modern studio bedsitter right in Solwezi Town (High-Cost) near banks, supermarkets, and mine shuttle pickup points. Fitted kitchenette, geyser, Wi-Fi-ready ducting, paved yard, and 24-hour gate security.',
        districtId: solweziId,
        suburbArea: 'Town (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'bedsitter',
        tenureType: 'not_applicable',
        priceNgwee: 2_200_00, // K2,200 / month
        pricePeriod: 'per_month',
        depositNgwee: 2_200_00,
        bedrooms: 0,
        bathrooms: 1,
        areaSqm: 32,
        areaHectares: null,
        furnished: true,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/bedsitter-town.jpg'],
      },
      {
        slug: 'neat-bedsitter-manyama-market-corridor',
        title: 'Self-Contained Bedsitter — Manyama Market Suburb',
        description:
          'Well-maintained bedsitter in Manyama ideal for mine contractors or young professionals working along the Lumwana–Solwezi corridor. Tiled interior, private bath, borehole water, and walled yard.',
        districtId: manyamaId,
        suburbArea: 'Manyama Market Area',
        transactionType: 'for_rent',
        propertyType: 'bedsitter',
        tenureType: 'not_applicable',
        priceNgwee: 1_100_00, // K1,100 / month
        pricePeriod: 'per_month',
        depositNgwee: 1_100_00,
        bedrooms: 0,
        bathrooms: 1,
        areaSqm: 25,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/bedsitter-manyama.jpg'],
      },

      // ---- 1-BEDROOM FLATS & COTTAGES (K1,900 – K2,800) ----
      {
        slug: '1bed-modern-flat-urban-solwezi',
        title: 'Modern 1-Bedroom Flat — Urban, Solwezi (Medium-Cost)',
        description:
          'Spacious 1-bedroom apartment in a quiet 4-unit complex in Urban, Solwezi. Open-plan living room and fitted kitchen, bedroom with built-in wardrobe, hot-water geyser, paved parking, and electric fence.',
        districtId: solweziId,
        suburbArea: 'Urban, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 2_800_00, // K2,800 / month
        pricePeriod: 'per_month',
        depositNgwee: 2_800_00,
        bedrooms: 1,
        bathrooms: 1,
        areaSqm: 54,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/flat-urban-1bed.jpg'],
      },
      {
        slug: '1bed-cottage-messengers-solwezi',
        title: 'Quiet 1-Bedroom Standalone Cottage — Messengers Suburb, Solwezi',
        description:
          'Private 1-bedroom cottage in Messengers suburb of Solwezi. Separate lounge, tiled kitchen with cabinets, borehole water, shade trees, and close proximity to government offices and town.',
        districtId: solweziId,
        suburbArea: 'Messengers Suburb, Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 1_900_00, // K1,900 / month
        pricePeriod: 'per_month',
        depositNgwee: 1_900_00,
        bedrooms: 1,
        bathrooms: 1,
        areaSqm: 58,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/cottage-messengers-1bed.jpg'],
      },
      {
        slug: '1bed-flat-manyama-township',
        title: 'Newly Built 1-Bedroom Flat — Manyama Township (Medium-Cost)',
        description:
          'Freshly painted 1-bedroom flat in Manyama Township with tiled floors, fitted kitchen sink, own ZESCO prepaid meter, borehole with overhead tank, and secure sliding gate.',
        districtId: manyamaId,
        suburbArea: 'Manyama Township (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 2_200_00, // K2,200 / month
        pricePeriod: 'per_month',
        depositNgwee: 2_200_00,
        bedrooms: 1,
        bathrooms: 1,
        areaSqm: 48,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/flat-manyama-1bed.jpg'],
      },

      // ---- 2-BEDROOM FLATS & HOUSES (K3,500 – K5,200) ----
      {
        slug: '2bed-master-self-contained-flat-mushitala-solwezi',
        title: '2-Bedroom Master Self-Contained Flat — Mushitala (High-Cost), Solwezi',
        description:
          'Contemporary 2-bedroom apartment in Mushitala (High-Cost) with master en-suite, modern kitchen cabinets, spacious lounge, paved courtyard, borehole water, and solar backup lighting.',
        districtId: solweziId,
        suburbArea: 'Mushitala (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 5_200_00, // K5,200 / month
        pricePeriod: 'per_month',
        depositNgwee: 5_200_00,
        bedrooms: 2,
        bathrooms: 2,
        areaSqm: 92,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/flat-mushitala-2bed.jpg'],
      },
      {
        slug: '2bed-modern-semi-detached-kandundu-solwezi',
        title: '2-Bedroom Semi-Detached Flat — Kandundu, Solwezi (Medium-Cost)',
        description:
          'Well-finished 2-bedroom semi-detached flat in Kandundu with tiled rooms, fitted wardrobes, private washing area, borehole water supply, and secure wall fence along a graded road.',
        districtId: solweziId,
        suburbArea: 'Kandundu, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 3_800_00, // K3,800 / month
        pricePeriod: 'per_month',
        depositNgwee: 3_800_00,
        bedrooms: 2,
        bathrooms: 1,
        areaSqm: 84,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/flat-kandundu-2bed.jpg'],
      },
      {
        slug: '2bed-house-weighbridge-solwezi',
        title: '2-Bedroom Standalone House — Weighbridge, Solwezi (Medium-Cost)',
        description:
          'Convenient 2-bedroom standalone house near Solwezi Weighbridge with quick tarmac access to Kansanshi and the Chingola highway. Fitted kitchen, clean bath, spacious yard for 2 vehicles, and borehole.',
        districtId: solweziId,
        suburbArea: 'Weighbridge, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 4_200_00, // K4,200 / month
        pricePeriod: 'per_month',
        depositNgwee: 4_200_00,
        bedrooms: 2,
        bathrooms: 2,
        areaSqm: 96,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-weighbridge-2bed.jpg'],
      },
      {
        slug: '2bed-modern-flat-manyama-new-site',
        title: '2-Bedroom Modern Flat — Manyama New Site (Medium-Cost)',
        description:
          'Spacious 2-bedroom rental flat in Manyama New Site featuring master en-suite, kitchen pantry, paved parking, solar backup inverter, and reliable borehole water.',
        districtId: manyamaId,
        suburbArea: 'Manyama New Site (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'apartment',
        tenureType: 'not_applicable',
        priceNgwee: 3_500_00, // K3,500 / month
        pricePeriod: 'per_month',
        depositNgwee: 3_500_00,
        bedrooms: 2,
        bathrooms: 2,
        areaSqm: 88,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/flat-manyama-2bed.jpg'],
      },

      // ---- 3-BEDROOM FAMILY HOUSES (K4,800 – K8,000) ----
      {
        slug: '3bed-family-house-kabitaka-solwezi',
        title: '3-Bedroom Master En-Suite Family House — Kabitaka (High-Cost), Solwezi',
        description:
          'Sought-after 3-bedroom standalone family home in Kabitaka (High-Cost) near Kabitaka Hills School and Solwezi City Mall. Includes fitted kitchen, dining room, tiled verandah, borehole, 5kVA solar backup, and wall fence.',
        districtId: solweziId,
        suburbArea: 'Kabitaka (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 8_000_00, // K8,000 / month
        pricePeriod: 'per_month',
        depositNgwee: 8_000_00,
        bedrooms: 3,
        bathrooms: 2,
        areaSqm: 185,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-kabitaka-3bed.jpg'],
      },
      {
        slug: '3bed-standalone-house-mbonge-solwezi',
        title: '3-Bedroom Standalone House in Wall Fence — Mbonge (High-Cost), Solwezi',
        description:
          'Comfortable 3-bedroom family residence in Mbonge (High-Cost) with spacious yard, front verandah, master self-contained bedroom, pantry, borehole with booster pump, and paved driveway.',
        districtId: solweziId,
        suburbArea: 'Mbonge (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 7_200_00, // K7,200 / month
        pricePeriod: 'per_month',
        depositNgwee: 7_200_00,
        bedrooms: 3,
        bathrooms: 2,
        areaSqm: 160,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: false,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-mbonge-3bed.jpg'],
      },
      {
        slug: '3bed-modern-house-magrade-solwezi',
        title: '3-Bedroom Newly Renovated House — Magrade, Solwezi (Medium-Cost)',
        description:
          'Freshly renovated 3-bedroom house in Magrade offering modern ceiling finishes, built-in wardrobes, fitted kitchen, prepaid ZESCO, borehole water, and secure perimeter wall fence.',
        districtId: solweziId,
        suburbArea: 'Magrade, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 5_500_00, // K5,500 / month
        pricePeriod: 'per_month',
        depositNgwee: 5_500_00,
        bedrooms: 3,
        bathrooms: 2,
        areaSqm: 165,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-magrade-3bed.jpg'],
      },
      {
        slug: '3bed-family-house-manyama-bypass-lumwana-road',
        title: '3-Bedroom Standalone House — Manyama Bypass (Lumwana Road)',
        description:
          'Spacious 3-bedroom home just off the Lumwana tarmac in Manyama. Ideal for families or corporate staff commuting to Lumwana or Kalumbila. Large lawn, borehole, solar backup, and wall fence.',
        districtId: manyamaId,
        suburbArea: 'Manyama Bypass, Lumwana Road (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 4_800_00, // K4,800 / month
        pricePeriod: 'per_month',
        depositNgwee: 4_800_00,
        bedrooms: 3,
        bathrooms: 2,
        areaSqm: 155,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-manyama-3bed.jpg'],
      },

      // ---- 4-BEDROOM HOUSES FOR RENT (Saviye Medium-Cost K6,500; High-Cost Mukuba/Kabitaka/Mushitala K8,800–K9,800) ----
      {
        slug: '4bed-family-house-saviye-solwezi',
        title: '4-Bedroom Family House for Rent — Saviye, Solwezi (Medium-Cost)',
        description:
          'Spacious 4-bedroom standalone family home in Saviye, Solwezi. Master bedroom en-suite, fitted kitchen, laundry room, borehole with overhead tank, solar lighting backup, and secure wall fence.',
        districtId: solweziId,
        suburbArea: 'Saviye, Solwezi (Medium-Cost)',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 6_500_00, // K6,500 / month
        pricePeriod: 'per_month',
        depositNgwee: 6_500_00,
        bedrooms: 4,
        bathrooms: 3,
        areaSqm: 230,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-saviye-4bed.jpg'],
      },
      {
        slug: '4bed-high-cost-house-mukuba-solwezi',
        title: '4-Bedroom High-Cost Family Residence — Mukuba, Solwezi',
        description:
          'Executive 4-bedroom standalone home in the prestigious Mukuba high-cost residential area of Solwezi. Two en-suite bedrooms, modern fitted kitchen, landscaped garden, 5kVA solar backup, borehole, and electric fence.',
        districtId: solweziId,
        suburbArea: 'Mukuba (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 9_800_00, // K9,800 / month
        pricePeriod: 'per_month',
        depositNgwee: 9_800_00,
        bedrooms: 4,
        bathrooms: 3,
        areaSqm: 280,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-mukuba-4bed.jpg'],
      },
      {
        slug: '4bed-furnished-corporate-house-kabitaka-hills-solwezi',
        title: 'Furnished 4-Bedroom Executive House — Kabitaka (High-Cost), Solwezi',
        description:
          'Well-appointed 4-bedroom home in Kabitaka (High-Cost) suited for family or corporate leases. Air-conditioned lounge, modern appliances, solar hybrid backup, borehole, worker cottage, and electric fence.',
        districtId: solweziId,
        suburbArea: 'Kabitaka (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 9_500_00, // K9,500 / month
        pricePeriod: 'per_month',
        depositNgwee: 9_500_00,
        bedrooms: 4,
        bathrooms: 3,
        areaSqm: 270,
        areaHectares: null,
        furnished: true,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-kabitaka-4bed.jpg'],
      },
      {
        slug: '4bed-spacious-family-house-mushitala-solwezi',
        title: '4-Bedroom Spacious Family House — Mushitala (High-Cost), Solwezi',
        description:
          'Generous 4-bedroom standalone home in Mushitala (High-Cost) with large paved yard, master en-suite, separate dining and TV lounge, borehole with 5,000L tank, solar lighting backup, and high wall fence.',
        districtId: solweziId,
        suburbArea: 'Mushitala (High-Cost), Solwezi',
        transactionType: 'for_rent',
        propertyType: 'house',
        tenureType: 'not_applicable',
        priceNgwee: 8_800_00, // K8,800 / month
        pricePeriod: 'per_month',
        depositNgwee: 8_800_00,
        bedrooms: 4,
        bathrooms: 3,
        areaSqm: 245,
        areaHectares: null,
        furnished: false,
        hasBorehole: true,
        hasSolarBackup: true,
        hasWallFence: true,
        imageUrls: ['/images/properties/house-mushitala-4bed.jpg'],
      },
    ];

    // Rename legacy Saviye slug in-place if present so zero duplicates exist
    await client.query(
      `UPDATE properties
       SET slug = '4bed-family-house-saviye-solwezi'
       WHERE slug = '4bed-executive-residence-ssaviye-solwezi'
         AND NOT EXISTS (SELECT 1 FROM properties WHERE slug = '4bed-family-house-saviye-solwezi')`
    );

    for (const p of seededProperties) {
      await client.query(
        `INSERT INTO properties (
           owner_id, district_id, slug, title, description, transaction_type, property_type,
           tenure_type, price_ngwee, price_period, deposit_ngwee, suburb_area,
           bedrooms, bathrooms, area_sqm, area_hectares,
           furnished, has_borehole, has_solar_backup, has_wall_fence, status, image_urls
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'active',$21::jsonb)
         ON CONFLICT (slug) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           suburb_area = EXCLUDED.suburb_area,
           price_ngwee = EXCLUDED.price_ngwee,
           deposit_ngwee = EXCLUDED.deposit_ngwee,
           image_urls = EXCLUDED.image_urls,
           updated_at = NOW()`,
        [
          sellerId,
          p.districtId,
          p.slug,
          p.title,
          p.description,
          p.transactionType,
          p.propertyType,
          p.tenureType,
          p.priceNgwee,
          p.pricePeriod,
          p.depositNgwee,
          p.suburbArea,
          p.bedrooms,
          p.bathrooms,
          p.areaSqm,
          p.areaHectares,
          p.furnished,
          p.hasBorehole,
          p.hasSolarBackup,
          p.hasWallFence,
          JSON.stringify(p.imageUrls),
        ]
      );
    }

    // 9. Seeded Local Services & Trades (Maids, Carpentry, Welding, Plumbing, Solar, Auto, Tutoring, etc.)
    const seededServices = [
      {
        slug: 'vetted-domestic-maid-deep-cleaning-solwezi',
        title: 'Vetted Domestic Maid & Weekly Home Deep Cleaning — Solwezi',
        description:
          'Reliable, NRC-verified domestic housekeeping and deep-cleaning service for homes in Kabitaka, Saviye, Mushitala, and Urban. Covers sweeping, mopping, laundry, ironing, kitchen sanitization, and move-in/move-out cleaning.',
        districtId: solweziId,
        suburbArea: 'Kabitaka, Saviye & Urban, Solwezi',
        serviceCategory: 'maids_cleaning',
        pricingModel: 'per_day',
        rateNgwee: 350_00, // K350 / day
        experienceYears: 5,
        availabilityNote: 'Mon–Sat, 07:30–16:30',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/properties/executive-apartment-kalumbila.jpg'],
      },
      {
        slug: 'full-time-live-out-housekeeper-solwezi',
        title: 'Experienced Live-Out Housekeeper & Nanny — Solwezi Town & Magrade',
        description:
          'Trustworthy full-time live-out maid and childcare helper with strong references in Solwezi. Available Monday to Saturday for family homes in Magrade, Messengers, Urban, and Mushitala.',
        districtId: solweziId,
        suburbArea: 'Magrade, Messengers & Town, Solwezi',
        serviceCategory: 'maids_cleaning',
        pricingModel: 'per_month',
        rateNgwee: 2_200_00, // K2,200 / month
        experienceYears: 6,
        availabilityNote: 'Mon–Sat, 07:00–17:00',
        backgroundChecked: true,
        toolsIncluded: false,
        imageUrls: ['/images/properties/executive-apartment-kalumbila.jpg'],
      },
      {
        slug: 'custom-carpentry-kitchen-wardrobes-solwezi',
        title: 'Custom Carpentry: Fitted Kitchen Units, Wardrobes & Doors — Solwezi',
        description:
          'Master carpenter & joiner crafting custom built-in wardrobes, melamine/hardwood kitchen cabinets, TV stands, roofing trusses, and solid timber doors across Solwezi and Manyama. Free site measurements.',
        districtId: solweziId,
        suburbArea: 'Mushitala & Town Workshop, Solwezi',
        serviceCategory: 'carpentry',
        pricingModel: 'fixed_job',
        rateNgwee: 3_500_00, // Starting K3,500
        experienceYears: 9,
        availabilityNote: 'Mon–Sat, 08:00–17:30',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/timber-study-desk.jpg'],
      },
      {
        slug: 'welding-sliding-gates-burglar-bars-solwezi',
        title: 'Welding & Metal Fabrication: Sliding Gates, Burglar Bars & Tank Stands',
        description:
          'Heavy-duty steel fabrication in Solwezi (Weighbridge & Kyawama). We build and install sliding driveway gates, window burglar bars, elevated 5,000L water tank stands, and carport steel structures.',
        districtId: solweziId,
        suburbArea: 'Weighbridge & Kyawama, Solwezi',
        serviceCategory: 'welding_fabrication',
        pricingModel: 'fixed_job',
        rateNgwee: 4_500_00, // Starting K4,500
        experienceYears: 11,
        availabilityNote: 'Mon–Sat, 07:30–18:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/cordless-drill-kit.jpg'],
      },
      {
        slug: 'plumbing-borehole-geyser-repairs-solwezi',
        title: 'Licensed Plumber: Borehole Pumps, Geysers & Pipework — Solwezi',
        description:
          'Fast-response residential and commercial plumbing across Kabitaka, Mbonge, Kandundu, and Saviye. Submersible pump installations, overhead tank plumbing, solar geysers, and leak repairs.',
        districtId: solweziId,
        suburbArea: 'Kabitaka, Mbonge & Kandundu, Solwezi',
        serviceCategory: 'plumbing',
        pricingModel: 'fixed_job',
        rateNgwee: 650_00, // Callout / standard repair K650
        experienceYears: 8,
        availabilityNote: 'Mon–Sun, Emergency Callouts Available',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/properties/solwezi-rental-flats.jpg'],
      },
      {
        slug: 'certified-electrician-solar-inverter-installer-solwezi',
        title: 'Certified Electrician & 5kVA Solar Inverter Installations — Solwezi & Manyama',
        description:
          'ERB-compliant house wiring, ZESCO DB board upgrades, and complete hybrid solar inverter + LiFePO4 battery installations for homes and lodges in Solwezi, Manyama, and Kalumbila.',
        districtId: solweziId,
        suburbArea: 'Town & All Solwezi Suburbs',
        serviceCategory: 'electrical_solar',
        pricingModel: 'fixed_job',
        rateNgwee: 1_800_00, // Standard solar/electrical install labour
        experienceYears: 10,
        availabilityNote: 'Mon–Sat, 08:00–17:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/solar-inverter-5kva.jpg'],
      },
      {
        slug: 'house-painting-ceramic-tiling-solwezi',
        title: 'Interior/Exterior Painting & Ceramic Floor Tiling — Solwezi',
        description:
          'Precision wall skimming, weatherguard exterior painting, and porcelain/ceramic floor & bathroom wall tiling for new builds and rental renovations in Mushitala, Kandundu, and Kabitaka.',
        districtId: solweziId,
        suburbArea: 'Kandundu & Mushitala, Solwezi',
        serviceCategory: 'painting_tiling',
        pricingModel: 'per_day',
        rateNgwee: 550_00, // K550 / day per artisan
        experienceYears: 7,
        availabilityNote: 'Mon–Sat, 07:30–17:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/properties/zambian-3bed-family-house.jpg'],
      },
      {
        slug: 'mobile-auto-mechanic-4x4-manyama-solwezi',
        title: 'Mobile 4x4 & Light Vehicle Mechanic — Manyama & Solwezi Corridor',
        description:
          'On-site vehicle diagnostics, brake pads, suspension, clutch, and full engine servicing for Toyota Hilux, Land Cruiser, Fortuner, and sedans in Manyama and Solwezi.',
        districtId: manyamaId,
        suburbArea: 'Manyama Township & Lumwana Road',
        serviceCategory: 'mechanics_auto',
        pricingModel: 'fixed_job',
        rateNgwee: 850_00, // Standard service labour K850
        experienceYears: 12,
        availabilityNote: 'Mon–Sun, 07:00–19:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/cordless-drill-kit.jpg'],
      },
      {
        slug: 'garden-landscaping-lawn-care-ssaviye-solwezi',
        title: 'Garden Landscaping, Lawn Mowing & Yard Maintenance — Saviye & Kabitaka',
        description:
          'Professional lawn installation, hedge trimming, tree pruning, and monthly garden maintenance for executive residences and corporate compounds in Saviye and Kabitaka Hills.',
        districtId: solweziId,
        suburbArea: 'Saviye & Kabitaka Hills, Solwezi',
        serviceCategory: 'landscaping_gardening',
        pricingModel: 'per_day',
        rateNgwee: 400_00, // K400 / day
        experienceYears: 5,
        availabilityNote: 'Mon–Sat, 07:30–16:30',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/properties/modern-solwezi-house.jpg'],
      },
      {
        slug: 'home-tutoring-maths-science-college-solwezi',
        title: 'Private Home Tutoring: Grade 8–12 Maths, Physics & ICT — Solwezi',
        description:
          'Qualified secondary school educator offering structured after-school and weekend tutoring for ECZ and Cambridge IGCSE Mathematics, Physics, Chemistry, and Computer Studies.',
        districtId: solweziId,
        suburbArea: 'College & Urban, Solwezi',
        serviceCategory: 'tutoring_training',
        pricingModel: 'per_hour',
        rateNgwee: 180_00, // K180 / hour
        experienceYears: 7,
        availabilityNote: 'Mon–Sat, 15:00–19:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/business-laptop-i5.jpg'],
      },
      {
        slug: 'local-moving-light-truck-hire-solwezi-manyama',
        title: 'Home Moving, Furniture Delivery & 3-Ton Truck Hire — Solwezi / Manyama',
        description:
          'Safe household relocation, hardware delivery, and 3-ton covered truck hire with loading helpers across Solwezi, Manyama, and Kalumbila.',
        districtId: manyamaId,
        suburbArea: 'Solwezi ↔ Manyama ↔ Kalumbila',
        serviceCategory: 'transport_moving',
        pricingModel: 'fixed_job',
        rateNgwee: 1_200_00, // Local move starting K1,200
        experienceYears: 6,
        availabilityNote: 'Mon–Sun, 06:30–19:00',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/properties/commercial-plaza-solwezi.jpg'],
      },
      {
        slug: 'electric-fence-gate-motor-installation-solwezi',
        title: 'Electric Fence, Automated Gate Motor & CCTV Installation — Solwezi',
        description:
          'Certified security installer for 8-strand electric wall fences, Centurion sliding gate motors, and smartphone-monitored solar CCTV systems in Saviye, Kabitaka, and Mushitala.',
        districtId: solweziId,
        suburbArea: 'Saviye, Kabitaka & Mushitala, Solwezi',
        serviceCategory: 'security_fencing',
        pricingModel: 'fixed_job',
        rateNgwee: 5_500_00, // Gate motor / fence package starting K5,500
        experienceYears: 8,
        availabilityNote: 'Mon–Sat, 08:00–17:30',
        backgroundChecked: true,
        toolsIncluded: true,
        imageUrls: ['/images/listings/cordless-drill-kit.jpg'],
      },
    ];

    for (const s of seededServices) {
      await client.query(
        `INSERT INTO service_listings (
           provider_id, district_id, slug, title, description, service_category,
           pricing_model, rate_ngwee, suburb_area, experience_years, availability_note,
           background_checked, tools_included, status, image_urls
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active',$14::jsonb)
         ON CONFLICT (slug) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           image_urls = EXCLUDED.image_urls,
           updated_at = NOW()`,
        [
          sellerId,
          s.districtId,
          s.slug,
          s.title,
          s.description,
          s.serviceCategory,
          s.pricingModel,
          s.rateNgwee,
          s.suburbArea,
          s.experienceYears,
          s.availabilityNote,
          s.backgroundChecked,
          s.toolsIncluded,
          JSON.stringify(s.imageUrls),
        ]
      );
    }

    // 10. Seed 245 Unique Non-Duplicate Marketplace Listings across all 7 categories
    const bulkCount = await seedBulkMarketplaceListings(
      client,
      sellerId,
      { solweziId, manyamaId, kalumbilaId },
      zachiId
    );
    console.log(`[seed] bulk unique marketplace listings inserted: ${bulkCount}`);
  });

  console.log('[seed] synthetic dev accounts & listings upserted');
}

seedSyntheticData()
  .then(async () => {
    await pool.end();
    console.log('[seed] done');
  })
  .catch(async (err) => {
    console.error('[seed] failed:', err);
    await pool.end();
    process.exit(1);
  });
