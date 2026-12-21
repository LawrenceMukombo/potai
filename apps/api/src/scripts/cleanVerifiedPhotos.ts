import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../db.js';

const VERIFIED_LISTING_PHOTOS: Record<string, string> = {
  'electronics-acer-aspire-5-15-6-core-i3-8gb-256gb-ssd':
    '/images/catalog/pro-electronics-acer-aspire-5-15-6-core-i3-8gb-256gb-ssd.jpg',
  'electronics-apple-macbook-air-m2-13-inch-8gb-256gb-midnight':
    '/images/catalog/pro-electronics-apple-macbook-air-m2-13-inch-8gb-256gb-midnight.jpg',
  'electronics-dell-latitude-5420-core-i7-16gb-512gb-nvme':
    '/images/catalog/pro-electronics-dell-latitude-5420-core-i7-16gb-512gb-nvme.jpg',
  'electronics-epson-ecotank-l3250-wi-fi-all-in-one-tank-printer':
    '/images/catalog/pro-electronics-epson-ecotank-l3250-wi-fi-all-in-one-tank-printe.jpg',
  'electronics-hisense-43-inch-full-hd-smart-vidaa-led-tv':
    '/images/catalog/pro-electronics-hisense-43-inch-full-hd-smart-vidaa-led-tv.jpg',
  'electronics-hisense-65-inch-4k-uhd-qled-smart-tv':
    '/images/catalog/pro-electronics-hisense-65-inch-4k-uhd-qled-smart-tv.jpg',
  'electronics-hp-laserjet-pro-m404dn-mono-duplex-printer':
    '/images/catalog/pro-electronics-hp-laserjet-pro-m404dn-mono-duplex-printer.jpg',
  'electronics-hp-probook-450-g9-core-i5-16gb-ram-512gb-ssd':
    '/images/catalog/pro-electronics-hp-probook-450-g9-core-i5-16gb-ram-512gb-ssd.jpg',
  'electronics-infinix-note-40-256gb-titan-gold-45w-charge':
    '/images/catalog/pro-electronics-infinix-note-40-256gb-titan-gold-45w-charge.jpg',
  'electronics-iphone-13-128gb-starlight-unlocked-91-battery':
    '/images/catalog/pro-electronics-iphone-13-128gb-starlight-unlocked-91-battery.jpg',
  'electronics-iphone-14-pro-256gb-deep-purple-unlocked':
    '/images/catalog/pro-electronics-iphone-14-pro-256gb-deep-purple-unlocked.jpg',
  'electronics-lenovo-thinkpad-t14-gen-2-ryzen-5-pro-16gb':
    '/images/catalog/pro-electronics-lenovo-thinkpad-t14-gen-2-ryzen-5-pro-16gb.jpg',
  'electronics-lg-50-inch-4k-uhd-webos-smart-tv':
    '/images/catalog/pro-electronics-lg-50-inch-4k-uhd-webos-smart-tv.jpg',
  'electronics-samsung-galaxy-a15-128gb-blue-black-dual-sim':
    '/images/catalog/pro-electronics-samsung-galaxy-a15-128gb-blue-black-dual-sim.jpg',
  'electronics-samsung-galaxy-a55-5g-256gb-awesome-navy':
    '/images/catalog/pro-electronics-samsung-galaxy-a55-5g-256gb-awesome-navy.jpg',
  'electronics-tecno-spark-20-pro-256gb-8gb-ram-dual-sim':
    '/images/catalog/pro-electronics-tecno-spark-20-pro-256gb-8gb-ram-dual-sim.jpg',
  'electronics-xiaomi-redmi-note-13-256gb-midnight-black':
    '/images/catalog/pro-electronics-xiaomi-redmi-note-13-256gb-midnight-black.jpg',
  'executive-laptop-workstation-manyama':
    '/images/catalog/pro-executive-laptop-workstation-manyama.jpg',
  'synthetic-business-laptop-i5-solwezi':
    '/images/catalog/pro-synthetic-business-laptop-i5-solwezi.jpg',
};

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

const NEW_CURATED_LISTINGS = [
  // 5 Men's Clothes
  {
    slug: 'mens-tailored-chitenge-accent-cotton-shirt-solwezi',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Men's Tailored Cotton Shirt with Zambian Chitenge Trim (M–XXL)",
    description: 'Crisp breathable 100% cotton smart-casual men’s shirt finished with authentic Zambian chitenge collar and cuff trim. Ideal for office Fridays, church, and family occasions.',
    priceNgwee: 480_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },
  {
    slug: 'mens-slim-fit-stretch-chino-trousers-navy-khaki',
    categorySlug: 'fashion',
    districtCode: 'MANYAMA',
    title: "Men's Slim-Fit Stretch Chino Trousers — Navy & Khaki (Sizes 30–40)",
    description: 'Durable cotton-elastane tailored chino trousers suitable for work and weekend wear across Solwezi and Manyama.',
    priceNgwee: 550_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },
  {
    slug: 'mens-3-pack-pique-cotton-polo-shirts-assorted',
    categorySlug: 'fashion',
    districtCode: 'KALUMBILA',
    title: "Men's 3-Pack Heavyweight Piqué Cotton Polo Shirts (Assorted Colors)",
    description: 'Bundle of 3 premium collared polo t-shirts in navy, emerald green, and charcoal grey. Pre-shrunk breathable fabric.',
    priceNgwee: 690_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },
  {
    slug: 'mens-executive-2-piece-tailored-office-suit-charcoal',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Men's Executive 2-Piece Tailored Office Suit — Charcoal Grey",
    description: 'Modern slim-cut single-breasted blazer and matching tailored trousers. Includes garment bag and spare buttons.',
    priceNgwee: 2_450_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },
  {
    slug: 'mens-genuine-leather-penny-loafers-brown',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Men's Genuine Leather Penny Loafers — Tan Brown (Sizes 40–45)",
    description: 'Hand-stitched full-grain leather slip-on loafers with cushioned insole and non-slip rubber heel.',
    priceNgwee: 890_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-mens-clothes.jpg',
  },

  // 5 Women's Clothes
  {
    slug: 'womens-zambian-chitenge-wrap-midi-dress-solwezi',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Women's Tailored Zambian Chitenge Wrap Midi Dress (Sizes S–XXL)",
    description: 'Vibrant wax-print chitenge wrap dress with adjustable waist tie, side pockets, and neat cotton lining.',
    priceNgwee: 620_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },
  {
    slug: 'womens-2-piece-executive-office-blazer-skirt-set',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Women's Executive 2-Piece Tailored Office Blazer & Pencil Skirt Set",
    description: 'Structured stretch-crepe ladies corporate suit available in royal blue, burgundy, and classic black.',
    priceNgwee: 1_350_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },
  {
    slug: 'womens-floral-chiffon-pleated-maxi-dress-summer',
    categorySlug: 'fashion',
    districtCode: 'KALUMBILA',
    title: "Women's Floral Chiffon Pleated Maxi Dress — Fully Lined",
    description: 'Lightweight flowing pleated maxi dress ideal for weddings, kitchen parties, and Sunday outings.',
    priceNgwee: 540_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },
  {
    slug: 'womens-stretch-high-waist-denim-jeans-jacket-combo',
    categorySlug: 'fashion',
    districtCode: 'MANYAMA',
    title: "Women's High-Waist Stretch Denim Jeans & Cropped Jacket Combo",
    description: 'Comfortable high-rise dark-wash denim paired with a matching classic button-front denim jacket.',
    priceNgwee: 780_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },
  {
    slug: 'womens-structured-leather-handbag-and-block-heels-set',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Women's Structured Tan Leather Handbag & Matching Block Heels Set",
    description: 'Spacious zip-top structured tote handbag with crossbody strap paired with comfortable 2-inch block heels.',
    priceNgwee: 980_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-womens-clothes.jpg',
  },

  // 5 Kids' Clothes
  {
    slug: 'kids-boys-cotton-polo-and-denim-jeans-2pc-set',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Kids' Boys Cotton Polo Shirt & Stretch Denim Jeans Set (Ages 4–12)",
    description: 'Soft everyday boys 2-piece outfit with adjustable elastic waist denim and breathable collared polo.',
    priceNgwee: 360_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },
  {
    slug: 'kids-girls-cotton-floral-party-dress-cardigan',
    categorySlug: 'fashion',
    districtCode: 'MANYAMA',
    title: "Kids' Girls 100% Cotton Floral Party Dress + Bolero Cardigan (Ages 3–10)",
    description: 'Comfortable lined cotton girls dress with matching knit cardigan for birthdays, church, and holidays.',
    priceNgwee: 390_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },
  {
    slug: 'kids-complete-zambian-school-uniform-starter-bundle',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Kids' Complete Primary School Uniform Bundle (2 Shirts, Shorts/Tunic & Socks)",
    description: 'Hard-wearing poly-cotton Zambian school uniform pack in grey/white and navy/white options.',
    priceNgwee: 450_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },
  {
    slug: 'kids-toddlers-warm-fleece-hoodie-jogger-tracksuit',
    categorySlug: 'fashion',
    districtCode: 'KALUMBILA',
    title: "Kids' & Toddlers' Warm Fleece Hoodie & Jogger Tracksuit (Ages 2–8)",
    description: 'Cozy brushed-fleece winter tracksuit perfect for cool Solwezi and Kalumbila mornings.',
    priceNgwee: 340_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },
  {
    slug: 'kids-lightweight-breathable-velcro-running-sneakers',
    categorySlug: 'fashion',
    districtCode: 'SOLWEZI',
    title: "Kids' Lightweight Mesh Velcro Running Sneakers (Sizes 26–36)",
    description: 'Easy-on velcro strap sports sneakers with cushioned sole and durable non-marking grip.',
    priceNgwee: 320_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/fashion-kids-clothes.jpg',
  },

  // 5 Mining Supplies & Industrial PPE
  {
    slug: 'mining-msa-style-hard-hat-helmet-with-led-cap-lamp',
    categorySlug: 'mining-supplies',
    districtCode: 'SOLWEZI',
    title: 'Mining Safety Hard Hat Helmet + Rechargeable Underground LED Cap Lamp',
    description: 'EN397 impact-resistant yellow mining helmet with ratchet suspension, chin strap, and IP68 waterproof 15-hour cordless LED cap lamp + charger. Mine-site compliant for Kansanshi & Sentinel.',
    priceNgwee: 1_250_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/mining-ppe-gear.jpg',
  },
  {
    slug: 'mining-heavy-duty-high-vis-reflective-conti-suit-overalls',
    categorySlug: 'mining-supplies',
    districtCode: 'KALUMBILA',
    title: 'Mining Heavy-Duty 100% Cotton High-Vis Reflective Conti Suit Overalls',
    description: 'Flame-retardant 300gsm acid-resistant 2-piece mining workwear suit with 50mm silver reflective tape on arms, torso, and legs (Sizes 34–48).',
    priceNgwee: 850_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/mining-ppe-gear.jpg',
  },
  {
    slug: 'mining-twin-cartridge-half-face-dust-respirator-kit',
    categorySlug: 'mining-supplies',
    districtCode: 'MANYAMA',
    title: 'Industrial Twin-Filter Half-Face Mining Dust & Gas Respirator Kit + 4 Cartridges',
    description: 'Silicone seal respirator mask with P100 particulate & organic vapor cartridges for crusher plants, underground haulage, and welding bays.',
    priceNgwee: 680_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/mining-ppe-gear.jpg',
  },
  {
    slug: 'mining-steel-toe-metatarsal-pvc-mining-gumboots',
    categorySlug: 'mining-supplies',
    districtCode: 'SOLWEZI',
    title: 'Heavy-Duty Steel-Toe & Steel-Midsole Mining Gumboots (S5 SRC Rated)',
    description: 'Oil, acid, and mud-resistant heavy-duty black mining gumboots with 200J steel toe cap and puncture-resistant steel midsole (Sizes 6–12).',
    priceNgwee: 790_00,
    condition: 'new',
    listingType: 'fixed_price',
    imageUrl: '/images/listings/safety-work-boots.jpg',
  },
  {
    slug: 'mining-full-body-safety-harness-double-lanyard-shock-absorber',
    categorySlug: 'mining-supplies',
    districtCode: 'KALUMBILA',
    title: 'Full-Body Working-at-Heights Mining Safety Harness + Double Shock Lanyard',
    description: 'Certified EN361 industrial fall-arrest harness with dorsal D-ring, heavy-duty scaffold hooks, and integrated shock absorber pack.',
    priceNgwee: 1_650_00,
    condition: 'new',
    listingType: 'offer_enabled',
    imageUrl: '/images/listings/mining-ppe-gear.jpg',
  },
];

function pickAccuratePhoto(cat: string, title: string): string {
  const t = title.toLowerCase();

  if (cat === 'mining-supplies') {
    if (/boot|gumboot|shoe/.test(t)) return '/images/listings/safety-work-boots.jpg';
    return '/images/listings/mining-ppe-gear.jpg';
  }

  if (cat === 'solar-energy') {
    if (/panel|monocrystalline|polycrystalline|folding solar/.test(t)) return '/images/listings/solar-panel-mono.jpg';
    if (/ecoflow|bluetti|power station|portable solar generator/.test(t)) return '/images/listings/solar-power-station.jpg';
    if (/water heater|geyser|evacuated|borehole|pump|floodlight|street light/.test(t)) return '/images/listings/solar-water-heater.jpg';
    if (/battery|lifepo4|gel|lithium|deep cycle|kwh/.test(t)) return '/images/listings/lifepo4-battery-48v.jpg';
    return '/images/listings/solar-inverter-5kva.jpg';
  }

  if (cat === 'home-living') {
    if (/fridge|freezer|refrigerator|cooler/.test(t)) return '/images/listings/home-fridge-freezer.jpg';
    if (/stove|gas|lpg|cylinder|cooker|oven|burner/.test(t)) return '/images/listings/home-gas-stove.jpg';
    if (/washing machine|washer|dryer|dishwasher/.test(t)) return '/images/listings/home-washing-machine.jpg';
    if (/bed|mattress|wardrobe|pillow|linen|duvet/.test(t)) return '/images/listings/home-bed-mattress.jpg';
    if (/kettle|air fryer|microwave|cookware|pot|iron|blender|toaster|utensil/.test(t)) {
      return '/images/listings/home-kitchen-appliances.jpg';
    }
    if (/desk|table|tv stand|console|bookcase|shelf|rack|cabinet/.test(t)) return '/images/listings/timber-study-desk.jpg';
    return '/images/listings/three-seater-sofa.jpg';
  }

  if (cat === 'hardware-tools') {
    if (/grinder|cutting disc|saw|cutter|sander/.test(t)) return '/images/listings/hw-angle-grinder.jpg';
    if (/weld|mig|mma|igbt|arc|inverter welder/.test(t)) return '/images/listings/hw-welding-machine.jpg';
    if (/compressor|generator|pressure washer|spray gun|pump|jack/.test(t)) return '/images/listings/hw-air-compressor.jpg';
    if (/helmet|hard hat|harness|respirator|ppe|overall/.test(t)) return '/images/listings/mining-ppe-gear.jpg';
    if (/boot|shoe/.test(t)) return '/images/listings/safety-work-boots.jpg';
    return '/images/listings/cordless-drill-kit.jpg';
  }

  if (cat === 'agriculture') {
    if (/egg|tray|poultry|chick/.test(t)) return '/images/listings/farm-eggs-tray.jpg';
    if (/honey|bee/.test(t)) return '/images/listings/agri-forest-honey.jpg';
    if (/feed|starter|finisher|layers|mash|fertilizer|compound|urea|maize|seed|bran|sack|bag/.test(t)) {
      return '/images/listings/agri-feed-fertilizer.jpg';
    }
    return '/images/listings/agri-fresh-produce.jpg';
  }

  if (cat === 'education') {
    if (/desk|chair|table|cabinet|whiteboard/.test(t)) return '/images/listings/timber-study-desk.jpg';
    if (/laptop|chromebook|tablet/.test(t)) return '/images/listings/business-laptop-i5.jpg';
    return '/images/listings/edu-books-stationery.jpg';
  }

  if (cat === 'fashion') {
    if (/kids|child|boy|girl|toddler|school uniform/.test(t)) return '/images/listings/fashion-kids-clothes.jpg';
    if (/women|ladies|dress|skirt|handbag|heels|blouse|chitenge wrap/.test(t)) return '/images/listings/fashion-womens-clothes.jpg';
    if (/boot|safety|work boot|gumboot/.test(t)) return '/images/listings/safety-work-boots.jpg';
    return '/images/listings/fashion-mens-clothes.jpg';
  }

  if (cat === 'electronics') {
    if (/monitor|tv|television|screen|projector/.test(t)) return '/images/listings/smart-tv-55inch.jpg';
    if (/phone|iphone|samsung|tecno|infinix|xiaomi|redmi|tablet|ipad|watch|speaker|headphone|camera|router|starlink|ups|cctv|drive|ssd|playstation|nintendo/.test(t)) {
      return '/images/listings/smartphone-5g.jpg';
    }
    return '/images/listings/business-laptop-i5.jpg';
  }

  return '/images/listings/business-laptop-i5.jpg';
}

async function run() {
  // 0. Ensure Mining Supplies & Industrial PPE category exists (idempotent upsert)
  await pool.query(
    `INSERT INTO categories (slug, name, description, is_active, sort_order)
     VALUES (
       'mining-supplies',
       'Mining Supplies & PPE',
       'Mine-compliant hard hats, cap lamps, reflective overalls, respirators, gumboots, and industrial safety gear for Solwezi, Kalumbila & Manyama.',
       TRUE,
       8
     )
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, is_active = TRUE`
  );

  // 0b. Seed 20 curated listings (5 Men's Clothes, 5 Women's Clothes, 5 Kids' Clothes, 5 Mining Supplies)
  const sellerRes = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE email = 'seller.demo@zambid.local' OR role_hint = 'seller' ORDER BY created_at ASC LIMIT 1`
  ).catch(() => pool.query<{ id: string }>(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`));
  const sellerId = sellerRes.rows[0]?.id;

  let addedNew = 0;
  if (sellerId) {
    const catRes = await pool.query<{ id: string; slug: string }>(`SELECT id, slug FROM categories`);
    const catMap = new Map(catRes.rows.map((r) => [r.slug, r.id]));
    const distRes = await pool.query<{ id: string; code: string }>(`SELECT id, code FROM districts`);
    const distMap = new Map(distRes.rows.map((r) => [r.code, r.id]));
    const ppRes = await pool.query<{ id: string }>(`SELECT id FROM pickup_points LIMIT 1`);
    const pickupId = ppRes.rows[0]?.id ?? null;

    for (const item of NEW_CURATED_LISTINGS) {
      const catId = catMap.get(item.categorySlug);
      const distId = distMap.get(item.districtCode) ?? distRes.rows[0]?.id;
      if (!catId || !distId) continue;

      const ins = await pool.query<{ id: string }>(
        `INSERT INTO listings (
           seller_id, category_id, district_id, pickup_point_id,
           slug, title, description, condition, listing_type,
           price_ngwee, quantity_available, inspection_eligible, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,5,TRUE,'active')
         ON CONFLICT (slug) DO NOTHING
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
      if (ins.rows[0]) {
        await pool.query(
          `INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`,
          [ins.rows[0].id, item.imageUrl, item.title]
        );
        addedNew++;
      }
    }
  }
  console.log('[clean] Added curated Men/Women/Kids Clothes & Mining Supplies listings:', addedNew);

  const archived = await pool.query(
    `UPDATE listings SET status = 'removed', updated_at = NOW()
     WHERE title ILIKE '%(Offer Test)%' AND status <> 'removed'
     RETURNING id`
  );
  console.log('[clean] Archived Offer Test listings:', archived.rowCount ?? 0);

  // 1. Sync exact verified studio photos for laptops, smartphones, TVs & printers
  let syncedListings = 0;
  for (const [slug, url] of Object.entries(VERIFIED_LISTING_PHOTOS)) {
    const lRes = await pool.query<{ id: string; title: string; media_id: string | null; url: string | null }>(
      `SELECT l.id, l.title, m.id AS media_id, m.url
       FROM listings l
       LEFT JOIN listing_media m ON m.listing_id = l.id AND m.sort_order = 0
       WHERE l.slug = $1 LIMIT 1`,
      [slug]
    );
    const row = lRes.rows[0];
    if (!row || row.url === url) continue;
    if (row.media_id) {
      await pool.query('UPDATE listing_media SET url = $1 WHERE id = $2', [url, row.media_id]);
    } else {
      await pool.query(
        'INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)',
        [row.id, url, row.title]
      );
    }
    syncedListings++;
  }
  console.log('[clean] Synced verified hardware/electronics studio photos:', syncedListings);

  // 2. Sync exact verified Zambian real estate & rental photos
  let syncedProperties = 0;
  for (const [slug, urls] of Object.entries(VERIFIED_PROPERTY_PHOTOS)) {
    const res = await pool.query(
      `UPDATE properties SET image_urls = $2::jsonb, updated_at = NOW()
       WHERE slug = $1 AND image_urls IS DISTINCT FROM $2::jsonb`,
      [slug, JSON.stringify(urls)]
    );
    syncedProperties += res.rowCount ?? 0;
  }
  console.log('[clean] Synced verified Zambian property photos:', syncedProperties);

  // 3. Sync exact verified local services & trades photos
  let syncedServices = 0;
  for (const [slug, urls] of Object.entries(VERIFIED_SERVICE_PHOTOS)) {
    const res = await pool.query(
      `UPDATE service_listings SET image_urls = $2::jsonb, updated_at = NOW()
       WHERE slug = $1 AND image_urls IS DISTINCT FROM $2::jsonb`,
      [slug, JSON.stringify(urls)]
    );
    syncedServices += res.rowCount ?? 0;
  }
  console.log('[clean] Synced verified service/trade photos:', syncedServices);

  // 4. Re-map ALL non-pinned active listings to accurate, verified, existing-on-disk studio photos
  const keepUrls = new Set(Object.values(VERIFIED_LISTING_PHOTOS));
  const publicDir = path.resolve(process.cwd(), '../web/public');

  const rows = await pool.query<{
    id: string;
    slug: string;
    title: string;
    cat: string;
    media_id: string | null;
    url: string | null;
  }>(
    `SELECT l.id, l.slug, l.title, c.slug AS cat, m.id AS media_id, m.url
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     LEFT JOIN listing_media m ON m.listing_id = l.id AND m.sort_order = 0
     WHERE l.status = 'active'`
  );

  let updatedCount = 0;
  let missingOnDisk = 0;
  for (const r of rows.rows) {
    if (r.url && keepUrls.has(r.url)) continue;
    const accurateUrl = pickAccuratePhoto(r.cat, r.title);
    if (r.url !== accurateUrl) {
      if (r.media_id) {
        await pool.query('UPDATE listing_media SET url = $1 WHERE id = $2', [accurateUrl, r.media_id]);
      } else {
        await pool.query(
          'INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)',
          [r.id, accurateUrl, r.title]
        );
      }
      updatedCount++;
    }
    const diskPath = path.join(publicDir, accurateUrl.replace(/^\//, ''));
    if (!fs.existsSync(diskPath)) missingOnDisk++;
  }

  console.log('[clean] Updated active listings to accurate category/item photos:', updatedCount);
  console.log('[clean] Missing image files on disk (MUST BE 0):', missingOnDisk);
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
