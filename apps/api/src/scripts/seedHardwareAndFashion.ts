import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_PUBLIC_DIR = path.resolve(__dirname, '../../../web/public');

interface CatalogSeedItem {
  categorySlug: 'hardware-tools' | 'fashion';
  slug: string;
  title: string;
  description: string;
  districtCode: 'SOLWEZI' | 'MANYAMA' | 'KALUMBILA';
  listingType: 'fixed_price' | 'offer_enabled' | 'auction_bid';
  condition: 'new' | 'like_new';
  priceNgwee: number;
  minOfferNgwee?: number;
  startingBidNgwee?: number;
  bidIncrementNgwee?: number;
  quantityAvailable: number;
  imageUrl: string;
  useAdminSeller?: boolean;
}

const ITEMS: CatalogSeedItem[] = [
  // 5 Verified Hardware & Tools Listings
  {
    categorySlug: 'hardware-tools',
    slug: 'makita-18v-brushless-circular-saw-kit-solwezi',
    title: 'Makita 18V Brushless Cordless Circular Saw + 2x 5.0Ah Batteries & Charger',
    description:
      'Heavy-duty 18V brushless cordless circular saw supplied with a 165mm tungsten-carbide wood blade, two 5.0Ah lithium-ion battery packs, and rapid charger. Ideal for roofing, carpentry, and site framing across Solwezi & Manyama.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 345_000,
    quantityAvailable: 4,
    imageUrl: '/images/catalog/pro-hardware-makita-18v-brushless-circular-saw-kit.jpg',
  },
  {
    categorySlug: 'hardware-tools',
    slug: 'sds-plus-1500w-rotary-hammer-drill-chisel-kit-manyama',
    title: '1500W Heavy-Duty SDS-Plus Rotary Hammer Drill & Chisel Kit (Hard Case)',
    description:
      '3-mode 1500W SDS-Plus rotary hammer (drill, hammer drill, and concrete chiseling) complete with pointed & flat steel chisels, masonry bits, auxiliary handle, and blow-molded carrying case.',
    districtCode: 'MANYAMA',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 265_000,
    minOfferNgwee: 235_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-hardware-sds-plus-1500w-rotary-hammer-drill-kit.jpg',
    useAdminSeller: true,
  },
  {
    categorySlug: 'hardware-tools',
    slug: '5-5kva-petrol-backup-generator-copper-winding-solwezi',
    title: '5.5kVA Heavy-Duty Petrol Backup Generator (Key Start · 100% Copper)',
    description:
      'Reliable 5.5kVA open-frame petrol generator with 100% copper alternator, AVR voltage stabilizer, pneumatic wheels, electric key start, and dual 230V AC sockets. Keeps workshops, borehole pumps, and homes running during ZESCO load shedding.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 1_180_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-hardware-5-5kva-petrol-backup-generator.jpg',
  },
  {
    categorySlug: 'hardware-tools',
    slug: '3-8m-telescopic-aluminum-extension-ladder-kalumbila',
    title: '3.8m Heavy-Duty Telescopic Aluminum Extension Ladder (150kg Rated)',
    description:
      'Compact foldable 3.8-meter aircraft-grade aluminum telescopic ladder with safety locking latches, wide stabilizer bar, and non-slip rubber feet. Fits easily into a car boot for electricians, solar installers, and painters.',
    districtCode: 'KALUMBILA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 215_000,
    quantityAvailable: 6,
    imageUrl: '/images/catalog/pro-hardware-3-8m-telescopic-aluminum-ladder.jpg',
    useAdminSeller: true,
  },
  {
    categorySlug: 'hardware-tools',
    slug: '108pc-chrome-vanadium-mechanic-socket-tool-set-solwezi',
    title: '108-Piece Chrome-Vanadium Mechanic Socket & Ratchet Tool Box Set',
    description:
      'Complete 1/4" & 1/2" drive metric socket set, reversible quick-release ratchets, spark plug sockets, universal joints, extension bars, Torx/Hex bits, and heavy-duty organized hard case.',
    districtCode: 'SOLWEZI',
    listingType: 'auction_bid',
    condition: 'new',
    priceNgwee: 148_000,
    startingBidNgwee: 115_000,
    bidIncrementNgwee: 10_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-hardware-108pc-mechanic-socket-tool-set.jpg',
  },

  // 5 Verified Fashion & Apparel Listings (Men's, Women's & Kids')
  {
    categorySlug: 'fashion',
    slug: 'mens-slim-fit-charcoal-3piece-executive-suit-solwezi',
    title: "Men's Slim-Fit Charcoal 3-Piece Executive Suit + Emerald Silk Tie",
    description:
      'Tailored charcoal-grey 3-piece executive suit (jacket, waistcoat, and flat-front trousers) crafted from breathable wool-blend suiting. Sizes 48–56 available for boardrooms, weddings, and formal events.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 225_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-fashion-mens-charcoal-3piece-executive-suit.jpg',
  },
  {
    categorySlug: 'fashion',
    slug: 'womens-zambian-chitenge-tailored-midi-dress-solwezi',
    title: "Women's Authentic Zambian Chitenge Tailored Midi Dress (Emerald & Gold)",
    description:
      'Professionally tailored 100% cotton Zambian chitenge / Ankara print midi dress in vibrant emerald, burnt orange, and gold geometric motifs. Fully lined with side pockets; sizes S–XXL.',
    districtCode: 'SOLWEZI',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 68_000,
    minOfferNgwee: 58_000,
    quantityAvailable: 8,
    imageUrl: '/images/catalog/pro-fashion-womens-zambian-chitenge-midi-dress.jpg',
    useAdminSeller: true,
  },
  {
    categorySlug: 'fashion',
    slug: 'mens-cognac-genuine-leather-oxford-shoes-manyama',
    title: "Men's Classic Cognac Genuine Leather Cap-Toe Oxford Dress Shoes",
    description:
      'Hand-finished cognac-brown genuine leather cap-toe Oxford shoes with cushioned leather insole, stitched welt, and durable non-slip heel. Available in EU sizes 41–45.',
    districtCode: 'MANYAMA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 95_000,
    quantityAvailable: 6,
    imageUrl: '/images/catalog/pro-fashion-mens-cognac-leather-oxford-shoes.jpg',
  },
  {
    categorySlug: 'fashion',
    slug: 'womens-tan-leather-handbag-crossbody-purse-set-kalumbila',
    title: "Women's 3-Piece Structured Tan Leather Tote Handbag, Crossbody & Wallet Set",
    description:
      'Elegant 3-piece matching warm-tan structured tote handbag, zip-top crossbody bag, and card wallet with gold-tone hardware and reinforced handles. Ideal for office and everyday wear.',
    districtCode: 'KALUMBILA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 85_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-fashion-womens-tan-leather-handbag-purse-set.jpg',
    useAdminSeller: true,
  },
  {
    categorySlug: 'fashion',
    slug: 'kids-3piece-smart-casual-weekend-outfit-set-solwezi',
    title: "Kids' Smart-Casual 4-Piece Weekend Outfit Set (Denim Jacket, Polo, Chinos & Sneakers)",
    description:
      'Soft, durable cotton smart-casual outfit set for kids aged 4–10 years: navy denim jacket, breathable striped polo shirt, beige chino shorts, and clean white casual sneakers.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 42_000,
    quantityAvailable: 7,
    imageUrl: '/images/catalog/pro-fashion-kids-3piece-smart-casual-outfit-set.jpg',
  },
];

async function run() {
  for (const item of ITEMS) {
    const absPath = path.join(WEB_PUBLIC_DIR, item.imageUrl.replace(/^\//, ''));
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing verified studio image on disk: ${absPath}`);
    }
  }

  const catRes = await query<{ id: string; slug: string }>(
    `SELECT id, slug FROM categories WHERE slug IN ('hardware-tools', 'fashion')`
  );
  const catBySlug = new Map(catRes.rows.map((c) => [c.slug, c.id]));

  const distRes = await query<{ id: string; code: string }>(`SELECT id, code FROM districts`);
  const distByCode = new Map(distRes.rows.map((d) => [d.code, d.id]));

  const pickupRes = await query<{ id: string }>(
    `SELECT id FROM pickup_points WHERE is_active = TRUE ORDER BY created_at ASC LIMIT 1`
  );
  const defaultPickupId = pickupRes.rows[0]?.id ?? null;

  const sellerRes = await query<{ id: string; email: string }>(
    `SELECT id, email FROM users WHERE email IN ('seller@synthetic.zambid.local', 'admin@zambid.local')`
  );
  const sellerUser = sellerRes.rows.find((u) => u.email === 'seller@synthetic.zambid.local') ?? sellerRes.rows[0];
  const adminUser = sellerRes.rows.find((u) => u.email === 'admin@zambid.local') ?? sellerUser;
  if (!sellerUser) throw new Error('No verified seller user found in DB.');

  let upserted = 0;
  for (const item of ITEMS) {
    const categoryId = catBySlug.get(item.categorySlug);
    const districtId = distByCode.get(item.districtCode) ?? distByCode.get('SOLWEZI');
    if (!categoryId || !districtId) continue;

    const ownerId = item.useAdminSeller && adminUser ? adminUser.id : sellerUser.id;
    const auctionEndsAt =
      item.listingType === 'auction_bid' ? new Date(Date.now() + 72 * 60 * 60 * 1000) : null;

    const res = await query<{ id: string }>(
      `INSERT INTO listings (
         seller_id, category_id, district_id, pickup_point_id,
         slug, title, description, condition, listing_type,
         price_ngwee, starting_bid_ngwee, current_bid_ngwee, bid_increment_ngwee,
         auction_ends_at, min_offer_ngwee, quantity_available,
         inspection_eligible, status, published_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7, $8, $9,
         $10, $11, $11, $12,
         $13, $14, $15,
         TRUE, 'active', NOW()
       )
       ON CONFLICT (slug) DO UPDATE SET
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         price_ngwee = EXCLUDED.price_ngwee,
         listing_type = EXCLUDED.listing_type,
         status = 'active',
         quantity_available = GREATEST(listings.quantity_available, EXCLUDED.quantity_available),
         updated_at = NOW()
       RETURNING id`,
      [
        ownerId,
        categoryId,
        districtId,
        defaultPickupId,
        item.slug,
        item.title,
        item.description,
        item.condition,
        item.listingType,
        item.priceNgwee,
        item.startingBidNgwee ?? null,
        item.bidIncrementNgwee ?? 5_000,
        auctionEndsAt,
        item.minOfferNgwee ?? null,
        item.quantityAvailable,
      ]
    );

    const listingId = res.rows[0]!.id;
    const existingMedia = await query<{ id: string }>(
      `SELECT id FROM listing_media WHERE listing_id = $1 AND sort_order = 0 LIMIT 1`,
      [listingId]
    );
    if (existingMedia.rows[0]) {
      await query(`UPDATE listing_media SET url = $1, alt_text = $2 WHERE id = $3`, [
        item.imageUrl,
        item.title,
        existingMedia.rows[0].id,
      ]);
    } else {
      await query(`INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`, [
        listingId,
        item.imageUrl,
        item.title,
      ]);
    }
    upserted += 1;
  }

  const counts = await query<{ slug: string; cnt: string }>(
    `SELECT c.slug, COUNT(*)::text AS cnt
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     WHERE c.slug IN ('hardware-tools', 'fashion') AND l.status = 'active'
     GROUP BY c.slug
     ORDER BY c.slug`
  );
  console.log(`[seedHardwareAndFashion] Upserted ${upserted} visually-verified items (5 Hardware + 5 Fashion).`);
  for (const row of counts.rows) {
    console.log(`[seedHardwareAndFashion] Active ${row.slug}: ${row.cnt}`);
  }
}

run()
  .catch((err) => {
    console.error('[seedHardwareAndFashion] failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
