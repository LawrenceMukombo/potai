import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_PUBLIC_DIR = path.resolve(__dirname, '../../../web/public');

interface MiningSeedItem {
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

const MINING_PPE_ITEMS: MiningSeedItem[] = [
  {
    slug: 'msa-vgard-white-mining-hard-hat-led-cap-lamp-kit-solwezi',
    title: 'MSA V-Gard Style White Mining Hard Hat + Rechargeable LED Cap Lamp & Charger',
    description:
      'Mine-compliant white HDPE safety helmet fitted with a waterproof high-lumen rechargeable LED cap lamp and USB charging dock. Built for underground, smelter, and night-shift operations at Kansanshi, Lumwana, and Sentinel mines.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 145_000,
    quantityAvailable: 12,
    imageUrl: '/images/catalog/pro-mining-hard-hat-led-cap-lamp-kit.jpg',
  },
  {
    slug: 'brown-leather-s3-steel-toe-mining-safety-boots-solwezi',
    title: 'Heavy-Duty Brown Full-Grain Leather S3 Steel-Toe Mining Safety Boots',
    description:
      'EN ISO 20345 S3 certified genuine leather mining safety boots with 200J steel toe cap, anti-penetration steel midsole, padded ankle support, and oil/acid-resistant lugged PU sole. Sizes 40–46 available.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 185_000,
    quantityAvailable: 10,
    imageUrl: '/images/catalog/pro-mining-s3-leather-safety-boots.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'black-leather-steel-toe-contractor-mining-boots-manyama',
    title: 'Black Genuine Leather Steel-Toe Contractor & Plant Safety Boots',
    description:
      'Rugged black pebble-grain leather safety boots with reinforced steel toe cap, shock-absorbing heel, and heat-resistant outsole. Popular with Manyama/Lumwana mine contractors and workshop technicians.',
    districtCode: 'MANYAMA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 155_000,
    quantityAvailable: 8,
    imageUrl: '/images/catalog/pro-fashion-black-steel-toe-chelsea-slip-on-safety-boots-sizes-7.jpg',
  },
  {
    slug: '3m-6000-full-face-respirator-mask-twin-filters-kalumbila',
    title: '3M 6000 Series Full-Face Mining Dust & Chemical Respirator + Twin Filters',
    description:
      'Genuine 3M 6000-series reusable full-face respirator with wide anti-fog polycarbonate visor and twin ABEK1 / P100 particulate & acid-gas cartridges. Protects against silica dust, acid mist, and smelter fumes.',
    districtCode: 'KALUMBILA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 168_000,
    quantityAvailable: 6,
    imageUrl: '/images/catalog/pro-mining-3m-half-face-respirator-p100.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'portable-digital-4-gas-mine-safety-detector-solwezi',
    title: 'Portable Digital 4-Gas Mine Safety Detector (CH₄, SO₂, NO₂, CO₂ · Alarm)',
    description:
      'Rechargeable handheld 4-gas industrial safety monitor with backlit LCD readout, loud audible/visual/vibration alarms, and rugged clip-on housing for confined spaces, shafts, and plant maintenance.',
    districtCode: 'SOLWEZI',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 680_000,
    minOfferNgwee: 610_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-mining-4-gas-detector-meter.jpg',
  },
  {
    slug: '3m-peltor-industrial-mining-ear-muffs-snr-31db-manyama',
    title: '3M Peltor Industrial Noise-Cancelling Mining Ear Muffs (SNR 31dB)',
    description:
      'Heavy-duty 3M Peltor Optime hearing protection ear muffs engineered for crusher plants, drill rigs, and heavy haulage workshops. Wide soft sealing rings for all-shift comfort.',
    districtCode: 'MANYAMA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 72_000,
    quantityAvailable: 15,
    imageUrl: '/images/catalog/pro-mining-peltor-ear-muffs.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'hi-vis-lime-reflective-mining-safety-vest-solwezi',
    title: 'High-Visibility Lime-Yellow Reflective Mining Safety Vest (EN ISO 20471)',
    description:
      'High-visibility day/night reflective safety vest with dual 50mm silver retro-reflective bands and Velcro front closure. Bulk contractor discounts available in Solwezi, Manyama & Kalumbila.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 28_000,
    quantityAvailable: 40,
    imageUrl: '/images/catalog/pro-mining-hi-vis-vest.jpg',
  },
  {
    slug: 'auto-darkening-industrial-welding-helmet-gloves-kalumbila',
    title: 'Auto-Darkening Industrial Welding Helmet + Heavy Red Gauntlet Gloves',
    description:
      'Solar-powered auto-darkening welding shield (DIN 9–13) paired with heat-resistant split-leather red welding gauntlets. Ready for boiler-making, bucket repair, and steel fabrication.',
    districtCode: 'KALUMBILA',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 129_000,
    minOfferNgwee: 112_000,
    quantityAvailable: 6,
    imageUrl: '/images/catalog/pro-mining-welding-helmet.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'reflective-mine-site-haul-road-safety-cones-pack-5-solwezi',
    title: 'Heavy-Duty Weighted Reflective Mine-Site Safety Cones (Pack of 5)',
    description:
      'Weighted-base industrial safety cones with high-intensity reflective collars for mine haul roads, demarcation zones, blasting perimeters, and civil construction sites.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 95_000,
    quantityAvailable: 10,
    imageUrl: '/images/catalog/pro-mining-safety-cone.jpg',
  },
  {
    slug: '9kg-industrial-dcp-fire-extinguisher-mine-vehicle-manyama',
    title: '9kg Industrial Dry-Chemical Fire Extinguisher (Mine Vehicle & Workshop Rated)',
    description:
      'Heavy-duty Class ABC dry-chemical powder fire extinguisher complete with pressure gauge, discharge hose, inspection tag, and wall/vehicle mounting bracket.',
    districtCode: 'MANYAMA',
    listingType: 'auction_bid',
    condition: 'new',
    priceNgwee: 138_000,
    startingBidNgwee: 105_000,
    bidIncrementNgwee: 10_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-mining-dcp-fire-extinguisher.jpg',
  },
];

async function run() {
  for (const item of MINING_PPE_ITEMS) {
    const absPath = path.join(WEB_PUBLIC_DIR, item.imageUrl.replace(/^\//, ''));
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing verified Mining PPE image on disk: ${absPath}`);
    }
  }

  const catRes = await query<{ id: string; slug: string }>(
    `SELECT id, slug FROM categories WHERE slug IN ('mining-supplies', 'mining-ppe') ORDER BY slug ASC LIMIT 1`
  );
  const category = catRes.rows[0];
  if (!category) throw new Error('Mining Supplies & PPE category not found.');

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
  for (const item of MINING_PPE_ITEMS) {
    const districtId = distByCode.get(item.districtCode) ?? distByCode.get('SOLWEZI');
    if (!districtId) continue;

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
        category.id,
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

  const totalRes = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM listings
     WHERE category_id = $1 AND status = 'active'`,
    [category.id]
  );

  console.log(`[seedMiningPpe] Upserted ${upserted} visually-verified Mining Supplies & PPE items into "${category.slug}".`);
  console.log(`[seedMiningPpe] Total active ${category.slug} listings now: ${totalRes.rows[0]?.cnt}`);
}

run()
  .catch((err) => {
    console.error('[seedMiningPpe] failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
