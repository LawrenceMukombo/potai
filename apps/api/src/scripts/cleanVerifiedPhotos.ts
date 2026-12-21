import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../db.js';

interface FlagshipListing {
  slug: string;
  categorySlug: string;
  districtCode: 'SOLWEZI' | 'MANYAMA' | 'KALUMBILA';
  title: string;
  description: string;
  priceNgwee: number;
  condition: 'new' | 'like_new' | 'good';
  listingType: 'fixed_price' | 'offer_enabled' | 'auction_bid';
  imageUrl: string;
}

// Exactly 3 flagship unique items per category (8 categories x 3 = 24 unique items, 24 unique verified photos)
const FLAGSHIP_24_LISTINGS: FlagshipListing[] = [
  // 1. Electronics (3 unique items, 3 unique studio photos)
  {
    slug: 'synthetic-business-laptop-i5-solwezi',
    categorySlug: 'electronics',
    districtCode: 'SOLWEZI',
    title: 'HP ProBook 450 G9 Core i5 16GB RAM 512GB SSD Laptop',
    description: 'Clean business laptop with Intel Core i5, 16GB DDR4 RAM, 512GB NVMe SSD, backlit keyboard, and original 65W charger. Eligible for supervised inspection in Solwezi.',
    priceNgwee: 4_500_00,
    condition: 'like_new',
    listingType: 'offer_enabled',
    imageUrl: '/images/catalog/pro-electronics-hp-probook-450-g9-core-i5-16gb-ram-512gb-ssd.jpg',
  },
  {
    slug: 'flagship-5g-smartphone-256gb-solwezi',
    categorySlug: 'electronics',
    districtCode: 'SOLWEZI',
    title: 'Apple iPhone 14 Pro 256GB Deep Purple — Factory Unlocked',
    description: 'Factory unlocked iPhone 14 Pro 256GB with 48MP ProRAW camera, Dynamic Island, Face ID working 100%, and 92% battery health. Clean IMEI verified.',
    priceNgwee: 17_500_00,
    condition: 'like_new',
    listingType: 'auction_bid',
    imageUrl: '/images/catalog/pro-electronics-iphone-14-pro-256gb-deep-purple-unlocked.jpg',
  },
  {
    slug: 'flagship-elec-hisense-65-4k-qled-tv',
    categorySlug: 'electronics',
    districtCode: 'MANYAMA',
    title: 'Hisense 65-Inch 4K UHD QLED Smart TV (VIDAA OS)',
    description: 'Brand-new boxed 65-inch 4K Quantum Dot Smart TV with Dolby Vision, HDR10+, built-in Netflix/YouTube, and 2-year local Zambian warranty.',
    priceNgwee: 15_900_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/catalog/pro-electronics-hisense-65-inch-4k-uhd-qled-smart-tv.jpg',
  },

  // 2. Solar & Energy (3 unique items, 3 unique studio photos)
  {
    slug: 'flagship-solar-5kva-hybrid-inverter',
    categorySlug: 'solar-energy',
    districtCode: 'SOLWEZI',
    title: '5kVA Hybrid Solar Inverter 48V MPPT Pure Sine Wave',
    description: 'Brand-new 5kVA 48V hybrid solar inverter with built-in 100A MPPT charge controller. Runs fridges, TVs, borehole pumps, and lights cleanly during ZESCO load-shedding.',
    priceNgwee: 12_500_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/solar-inverter-5kva.jpg',
  },
  {
    slug: 'flagship-solar-48v-100ah-lifepo4-battery',
    categorySlug: 'solar-energy',
    districtCode: 'KALUMBILA',
    title: '48V 100Ah LiFePO4 Wall-Mounted Solar Battery (5.12kWh)',
    description: 'Long-life 5.12kWh Lithium Iron Phosphate wall battery with smart BMS, LCD status screen, and 6,000+ deep cycles.',
    priceNgwee: 18_500_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/lifepo4-battery-48v.jpg',
  },
  {
    slug: 'flagship-solar-550w-mono-panel',
    categorySlug: 'solar-energy',
    districtCode: 'MANYAMA',
    title: '550W Monocrystalline Half-Cut Tier-1 Solar Panel',
    description: 'High-efficiency 550W monocrystalline PV solar module with anodized aluminum frame, IP68 junction box, and 25-year performance warranty.',
    priceNgwee: 2_150_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/solar-panel-mono.jpg',
  },

  // 3. Home & Living (3 unique items, 3 unique studio photos)
  {
    slug: 'flagship-home-three-seater-sofa',
    categorySlug: 'home-living',
    districtCode: 'KALUMBILA',
    title: 'Three-Seater Modern Fabric Sofa — Warm Grey',
    description: 'Sturdy hardwood-frame three-seater lounge sofa upholstered in durable warm-grey woven fabric with plush high-density cushions.',
    priceNgwee: 4_800_00,
    condition: 'like_new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/three-seater-sofa.jpg',
  },
  {
    slug: 'flagship-home-defy-350l-fridge',
    categorySlug: 'home-living',
    districtCode: 'SOLWEZI',
    title: 'Defy 350L Bottom-Freezer Frost-Free Fridge — Silver',
    description: 'Energy-efficient A+ stainless-silver fridge-freezer with frost-free cooling, water dispenser, and bright LED interior lighting.',
    priceNgwee: 9_400_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/home-fridge-freezer.jpg',
  },
  {
    slug: 'flagship-home-defy-4plate-gas-stove',
    categorySlug: 'home-living',
    districtCode: 'MANYAMA',
    title: 'Defy 4-Plate Gas & Electric Hybrid Stove (60cm)',
    description: 'Freestanding brushed stainless-steel 4-plate hybrid cooker (gas + electric plates) with thermo-fan oven — built for reliable Zambian kitchens.',
    priceNgwee: 6_250_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/home-gas-stove.jpg',
  },

  // 4. Hardware & Tools (3 unique items, 3 unique studio photos)
  {
    slug: 'flagship-hw-18v-cordless-drill-kit',
    categorySlug: 'hardware-tools',
    districtCode: 'SOLWEZI',
    title: '18V Brushless Cordless Drill & 45-Piece Bit Kit',
    description: 'Heavy-duty 18V brushless impact drill supplied with two 5.0Ah lithium batteries, fast charger, carry case, and multi-material drill bits.',
    priceNgwee: 1_950_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/cordless-drill-kit.jpg',
  },
  {
    slug: 'flagship-hw-bosch-9inch-angle-grinder',
    categorySlug: 'hardware-tools',
    districtCode: 'MANYAMA',
    title: 'Bosch 2200W 9-Inch Heavy-Duty Angle Grinder + 5 Discs',
    description: 'Industrial 2200W angle grinder built for steel fabrication, gate welding prep, concrete cutting, and masonry work.',
    priceNgwee: 2_350_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/hw-angle-grinder.jpg',
  },
  {
    slug: 'flagship-hw-250a-igbt-welder',
    categorySlug: 'hardware-tools',
    districtCode: 'KALUMBILA',
    title: '250A IGBT Inverter Arc Welding Machine + Helmet & Leads',
    description: 'Digital amp display 250A inverter welder running 2.5mm–4.0mm rods smoothly on single-phase power. Includes electrode holder, earth clamp, and auto-darkening helmet.',
    priceNgwee: 2_950_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/hw-welding-machine.jpg',
  },

  // 5. Agriculture (3 unique items, 3 unique studio photos)
  {
    slug: 'flagship-agri-fresh-farm-eggs',
    categorySlug: 'agriculture',
    districtCode: 'MANYAMA',
    title: 'Fresh Farm Brown Eggs — Tray of 30 (Grade A)',
    description: 'Farm-fresh brown shell eggs harvested daily from North-Western Province poultry farms in Manyama. Packed in sturdy 30-egg trays.',
    priceNgwee: 85_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/farm-eggs-tray.jpg',
  },
  {
    slug: 'flagship-agri-solwezi-forest-honey',
    categorySlug: 'agriculture',
    districtCode: 'SOLWEZI',
    title: '5L Pure Raw Organic Solwezi Forest Honey (Food-Grade)',
    description: 'Unheated, unfiltered golden miombo woodland honey harvested by North-Western Province beekeepers. Rich natural flavor.',
    priceNgwee: 650_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/agri-forest-honey.jpg',
  },
  {
    slug: 'flagship-agri-fresh-tomatoes-produce',
    categorySlug: 'agriculture',
    districtCode: 'KALUMBILA',
    title: '10kg Crate Farm-Fresh Ripe Tomatoes, Onions & Sweet Potatoes',
    description: 'Freshly harvested local farm produce box sorted for households, lodges, and restaurants across Solwezi, Manyama, and Kalumbila.',
    priceNgwee: 240_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/agri-fresh-produce.jpg',
  },

  // 6. Education & Books (3 unique items, 3 unique studio photos)
  {
    slug: 'flagship-edu-solid-timber-study-desk',
    categorySlug: 'education',
    districtCode: 'SOLWEZI',
    title: 'Solid Hardwood Study & Home Office Desk with Drawers',
    description: 'Hand-crafted Zambian hardwood study desk with smooth varnished tabletop, deep storage drawers, and sturdy frame.',
    priceNgwee: 2_650_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/timber-study-desk.jpg',
  },
  {
    slug: 'flagship-edu-textbooks-calculator-backpack',
    categorySlug: 'education',
    districtCode: 'MANYAMA',
    title: 'University & High-School Study Pack (Textbooks, Scientific Calculator & Backpack)',
    description: 'Complete semester starter pack with durable water-resistant navy laptop backpack, hardcover reference textbooks, notebooks, and scientific calculator.',
    priceNgwee: 780_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/edu-books-stationery.jpg',
  },
  {
    slug: 'flagship-edu-dell-latitude-student-laptop',
    categorySlug: 'education',
    districtCode: 'SOLWEZI',
    title: 'Dell Latitude 5420 Core i7 16GB RAM Student & Research Laptop',
    description: 'Fast 14-inch business-grade laptop ideal for university engineering, accounting, coding, and online classes. 512GB NVMe SSD and long battery life.',
    priceNgwee: 10_900_00,
    condition: 'like_new',
    listingType: 'offer_enabled',
    imageUrl: '/images/catalog/pro-electronics-dell-latitude-5420-core-i7-16gb-512gb-nvme.jpg',
  },

  // 7. Fashion & Apparel (3 unique items: Men's, Women's, Kids' — 3 unique photos)
  {
    slug: 'mens-tailored-chitenge-accent-cotton-shirt-solwezi',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Men's Tailored Cotton Shirt with Zambian Chitenge Trim & Chinos (M–XXL)",
    description: 'Crisp breathable 100% cotton smart-casual men’s shirt finished with authentic Zambian chitenge trim, styled for office Fridays, church, and family occasions.',
    priceNgwee: 480_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },
  {
    slug: 'womens-zambian-chitenge-wrap-midi-dress-solwezi',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Women's Boutique Tailored Dress & Modern Ladies Wear (Sizes S–XXL)",
    description: 'Elegant modern ladies boutique dresses with flattering tailored cuts, breathable fabric, and neat lining for office, church, and events.',
    priceNgwee: 620_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },
  {
    slug: 'kids-boys-cotton-polo-and-denim-jeans-2pc-set',
    categorySlug: 'fashion',
    districtCode: 'MANYAMA',
    title: "Kids' Durable Stretch Denim & Casual Outfit Collection (Ages 4–12)",
    description: 'Comfortable everyday kids denim jeans and casual cotton tops built for active school holidays and weekend play.',
    priceNgwee: 360_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },

  // 8. Mining Supplies & PPE (3 unique items, 3 unique photos)
  {
    slug: 'mining-msa-style-hard-hat-helmet-with-led-cap-lamp',
    categorySlug: 'mining-supplies',
    districtCode: 'SOLWEZI',
    title: 'Mining Safety Hard Hat Helmet + Underground LED Cap Lamp Kit',
    description: 'EN397 impact-resistant yellow mining safety helmet with ratchet suspension, chin strap, and rechargeable cap lamp mount. Mine-site compliant for Kansanshi & Sentinel.',
    priceNgwee: 1_250_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/mining-ppe-gear.jpg',
  },
  {
    slug: 'mining-steel-toe-metatarsal-pvc-mining-gumboots',
    categorySlug: 'mining-supplies',
    districtCode: 'KALUMBILA',
    title: 'Heavy-Duty Steel-Toe Leather & Mining Work Boots (S3/S5 Rated)',
    description: 'Oil, acid, and mud-resistant heavy-duty industrial mining boots with 200J steel toe cap and puncture-resistant sole (Sizes 6–12).',
    priceNgwee: 890_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/safety-work-boots.jpg',
  },
  {
    slug: 'flagship-mining-50l-workshop-air-compressor',
    categorySlug: 'mining-supplies',
    districtCode: 'MANYAMA',
    title: '50L 2.5HP Heavy-Duty Mining Workshop Air Compressor + Hose',
    description: 'Direct-drive industrial workshop air compressor with dual pressure gauges, safety valve, and coiled air hose for mine contractors and fleet maintenance.',
    priceNgwee: 4_900_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/hw-air-compressor.jpg',
  },
];

const VERIFIED_PROPERTY_PHOTOS: Record<string, string[]> = {
  '1bed-cottage-messengers-solwezi': ['/images/properties/cottage-messengers-1bed.jpg'],
  '1bed-flat-manyama-township': ['/images/properties/flat-manyama-1bed.jpg'],
  '1bed-modern-flat-urban-solwezi': ['/images/properties/flat-urban-1bed.jpg'],
  '2bed-house-weighbridge-solwezi': ['/images/properties/house-weighbridge-2bed.jpg'],
  '2bed-master-self-contained-flat-mushitala-solwezi': ['/images/properties/flat-mushitala-2bed.jpg'],
  '2bed-modern-flat-manyama-new-site': ['/images/properties/flat-manyama-2bed.jpg'],
  '2bed-modern-semi-detached-kandundu-solwezi': ['/images/properties/flat-kandundu-2bed.jpg'],
  '3bed-family-house-kabitaka-solwezi': ['/images/properties/house-kabitaka-3bed.jpg'],
  '3bed-family-house-manyama-bypass-lumwana-road': ['/images/properties/house-manyama-3bed.jpg'],
  '3bed-modern-house-magrade-solwezi': ['/images/properties/house-magrade-3bed.jpg'],
  '3bed-standalone-house-mbonge-solwezi': ['/images/properties/house-mbonge-3bed.jpg'],
  '4bed-family-house-saviye-solwezi': ['/images/properties/house-saviye-4bed.jpg'],
  '4bed-furnished-corporate-house-kabitaka-hills-solwezi': ['/images/properties/house-kabitaka-4bed.jpg'],
  '4bed-high-cost-house-mukuba-solwezi': ['/images/properties/house-mukuba-4bed.jpg'],
  '4bed-spacious-family-house-mushitala-solwezi': ['/images/properties/house-mushitala-4bed.jpg'],
  '5-hectare-titled-farm-smallholding-manyama': ['/images/properties/solwezi-rental-flats.jpg'],
  'affordable-self-contained-bedsitter-kyawama-solwezi': ['/images/properties/bedsitter-kyawama.jpg'],
  'commercial-retail-office-plaza-solwezi-cbd': ['/images/properties/commercial-plaza-solwezi.jpg'],
  'executive-4bed-family-house-kimbale-solwezi': ['/images/properties/modern-solwezi-house.jpg'],
  'executive-town-cbd-bedsitter-solwezi': ['/images/properties/bedsitter-town.jpg'],
  'furnished-2bed-executive-apartment-kalumbila': ['/images/properties/executive-apartment-kalumbila.jpg'],
  'modern-bedsitter-college-area-solwezi': ['/images/properties/modern-bedsitter-solwezi.jpg'],
  'neat-bedsitter-manyama-market-corridor': ['/images/properties/bedsitter-manyama.jpg'],
  'titled-residential-plot-40x30-mushitala-solwezi': ['/images/properties/titled-residential-plot.jpg'],
};

const VERIFIED_SERVICE_PHOTOS: Record<string, string[]> = {
  'certified-electrician-solar-inverter-installer-solwezi': ['/images/services/svc-solar-electrician.jpg'],
  'custom-carpentry-kitchen-wardrobes-solwezi': ['/images/services/svc-carpentry.jpg'],
  'electric-fence-gate-motor-installation-solwezi': ['/images/services/svc-security-cctv.jpg'],
  'full-time-live-out-housekeeper-solwezi': ['/images/services/svc-housekeeper.jpg'],
  'garden-landscaping-lawn-care-ssaviye-solwezi': ['/images/services/svc-landscaping.jpg'],
  'home-tutoring-maths-science-college-solwezi': ['/images/services/svc-tutoring.jpg'],
  'house-painting-ceramic-tiling-solwezi': ['/images/services/svc-painting-tiling.jpg'],
  'local-moving-light-truck-hire-solwezi-manyama': ['/images/services/svc-moving-truck.jpg'],
  'mobile-auto-mechanic-4x4-manyama-solwezi': ['/images/services/svc-auto-mechanic.jpg'],
  'plumbing-borehole-geyser-repairs-solwezi': ['/images/services/svc-plumbing.jpg'],
  'vetted-domestic-maid-deep-cleaning-solwezi': ['/images/services/svc-maid-cleaning.jpg'],
  'welding-sliding-gates-burglar-bars-solwezi': ['/images/services/svc-welding.jpg'],
};

async function run() {
  // 1. Ensure Mining Supplies & PPE category exists (idempotent upsert)
  await pool.query(
    `INSERT INTO categories (slug, name, description, is_active, sort_order)
     VALUES (
       'mining-supplies',
       'Mining Supplies & PPE',
       'Mine-compliant hard hats, cap lamps, reflective overalls, respirators, steel-toe boots, and industrial safety gear.',
       TRUE,
       8
     )
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, is_active = TRUE`
  );

  const sellerRes = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE email = 'seller.demo@zambid.local' ORDER BY created_at ASC LIMIT 1`
  );
  const fallbackUser = sellerRes.rows[0]
    ? sellerRes
    : await pool.query<{ id: string }>(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`);
  const sellerId = fallbackUser.rows[0]?.id;
  if (!sellerId) throw new Error('No users found in database; run db:seed first.');

  const catRes = await pool.query<{ id: string; slug: string }>(`SELECT id, slug FROM categories`);
  const catMap = new Map(catRes.rows.map((r) => [r.slug, r.id]));
  const distRes = await pool.query<{ id: string; code: string }>(`SELECT id, code FROM districts`);
  const distMap = new Map(distRes.rows.map((r) => [r.code, r.id]));
  const ppRes = await pool.query<{ id: string }>(`SELECT id FROM pickup_points LIMIT 1`);
  const pickupId = ppRes.rows[0]?.id ?? null;

  const publicDir = path.resolve(process.cwd(), '../web/public');
  let missingOnDisk = 0;
  const flagshipSlugs: string[] = [];

  // 2. Upsert all 24 flagship listings (3 per category, 24 completely unique photos)
  for (const item of FLAGSHIP_24_LISTINGS) {
    const catId = catMap.get(item.categorySlug);
    const distId = distMap.get(item.districtCode) ?? distRes.rows[0]?.id;
    if (!catId || !distId) continue;

    flagshipSlugs.push(item.slug);

    const upRes = await pool.query<{ id: string }>(
      `INSERT INTO listings (
         seller_id, category_id, district_id, pickup_point_id,
         slug, title, description, condition, listing_type,
         price_ngwee, quantity_available, inspection_eligible, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,5,TRUE,'active')
       ON CONFLICT (slug) DO UPDATE SET
         category_id = EXCLUDED.category_id,
         district_id = EXCLUDED.district_id,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         price_ngwee = EXCLUDED.price_ngwee,
         status = 'active',
         updated_at = NOW()
       RETURNING id`,
      [
        sellerId,
        catId,
        distId,
        pickupId,
        item.slug,
        item.title,
        item.description,
        item.condition,
        item.listingType,
        item.priceNgwee,
      ]
    );

    const listingId = upRes.rows[0]!.id;
    const mRes = await pool.query<{ id: string }>(
      `SELECT id FROM listing_media WHERE listing_id = $1 AND sort_order = 0 LIMIT 1`,
      [listingId]
    );
    if (mRes.rows[0]) {
      await pool.query(`UPDATE listing_media SET url = $1, alt_text = $2 WHERE id = $3`, [
        item.imageUrl,
        item.title,
        mRes.rows[0].id,
      ]);
    } else {
      await pool.query(
        `INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`,
        [listingId, item.imageUrl, item.title]
      );
    }

    const diskPath = path.join(publicDir, item.imageUrl.replace(/^\//, ''));
    if (!fs.existsSync(diskPath)) missingOnDisk++;
  }

  // 3. Soft-archive excess bulk-seeded listings (NO DELETE / NO WIPE) so every category shows ONLY 3 unique items with 3 unique photos
  const archivedRes = await pool.query(
    `UPDATE listings
     SET status = 'removed', updated_at = NOW()
     WHERE status = 'active'
       AND NOT (slug = ANY($1::text[]))`,
    [flagshipSlugs]
  );

  // 4. Sync verified property & service photos
  for (const [slug, urls] of Object.entries(VERIFIED_PROPERTY_PHOTOS)) {
    await pool.query(
      `UPDATE properties SET image_urls = $2::jsonb, updated_at = NOW()
       WHERE slug = $1 AND image_urls IS DISTINCT FROM $2::jsonb`,
      [slug, JSON.stringify(urls)]
    );
  }
  for (const [slug, urls] of Object.entries(VERIFIED_SERVICE_PHOTOS)) {
    await pool.query(
      `UPDATE service_listings SET image_urls = $2::jsonb, updated_at = NOW()
       WHERE slug = $1 AND image_urls IS DISTINCT FROM $2::jsonb`,
      [slug, JSON.stringify(urls)]
    );
  }

  console.log('[clean] Active flagship listings curated (3 per category x 8 categories):', flagshipSlugs.length);
  console.log('[clean] Unique flagship photos verified:', new Set(FLAGSHIP_24_LISTINGS.map((x) => x.imageUrl)).size);
  console.log('[clean] Soft-archived excess bulk listings (no rows deleted):', archivedRes.rowCount ?? 0);
  console.log('[clean] Missing image files on disk (MUST BE 0):', missingOnDisk);
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
