import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_PUBLIC_DIR = path.resolve(__dirname, '../../../web/public');

interface ElectronicsSeedItem {
  slug: string;
  title: string;
  description: string;
  districtCode: 'SOLWEZI' | 'MANYAMA' | 'KALUMBILA';
  listingType: 'fixed_price' | 'offer_enabled' | 'auction_bid';
  condition: 'new' | 'like_new' | 'used_good';
  priceNgwee: number;
  minOfferNgwee?: number;
  startingBidNgwee?: number;
  bidIncrementNgwee?: number;
  quantityAvailable: number;
  imageUrl: string;
  useAdminSeller?: boolean;
}

const ELECTRONICS_CATALOG: ElectronicsSeedItem[] = [
  // Smartphones (6 unique models with 6 unique studio photos)
  {
    slug: 'iphone-15-pro-256gb-natural-titanium-solwezi',
    title: 'Apple iPhone 15 Pro 256GB — Natural Titanium (Factory Unlocked)',
    description:
      'Grade-A Titanium iPhone 15 Pro 256GB, factory unlocked for MTN, Airtel & Zamtel 5G/LTE networks. A17 Pro chip, 48MP ProRAW camera, USB-C, 96%+ battery health. Available for supervised physical inspection at Zachi SecureTrade Desk, Solwezi.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'like_new',
    priceNgwee: 2_850_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-iphone-15-pro-256gb-natural-titanium.jpg',
  },
  {
    slug: 'samsung-galaxy-s24-ultra-512gb-titanium-gray-solwezi',
    title: 'Samsung Galaxy S24 Ultra 512GB — Titanium Gray + S-Pen (5G)',
    description:
      'Flagship Samsung Galaxy S24 Ultra 512GB / 12GB RAM with integrated S-Pen, 200MP quad-camera zoom, Galaxy AI features, and crisp 6.8" AMOLED 120Hz display. Factory unlocked Dual SIM + eSIM. BoZ escrow protected.',
    districtCode: 'SOLWEZI',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 2_680_000,
    minOfferNgwee: 2_450_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-samsung-galaxy-s24-ultra-512gb-titanium.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'iphone-14-pro-256gb-deep-purple-manyama',
    title: 'Apple iPhone 14 Pro 256GB — Deep Purple (Unlocked)',
    description:
      'Clean Apple iPhone 14 Pro 256GB Deep Purple with Dynamic Island, ProMotion 120Hz display, and triple-lens Pro camera. Original box & USB-C to Lightning cable included. Ready for inspection in Manyama or Solwezi.',
    districtCode: 'MANYAMA',
    listingType: 'fixed_price',
    condition: 'like_new',
    priceNgwee: 1_890_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-iphone-14-pro-256gb-deep-purple-unlocked.jpg',
  },
  {
    slug: 'samsung-galaxy-a55-5g-256gb-awesome-navy-solwezi',
    title: 'Samsung Galaxy A55 5G 256GB / 8GB RAM — Awesome Navy (Dual SIM)',
    description:
      'Brand-new sealed Samsung Galaxy A55 5G with aluminum frame, IP67 water resistance, 50MP OIS camera, and 5000mAh two-day battery. Ideal for business & personal use across North-Western Province.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 1_140_000,
    quantityAvailable: 4,
    imageUrl: '/images/catalog/pro-electronics-samsung-galaxy-a55-5g-256gb-awesome-navy.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'tecno-camon-30-pro-5g-256gb-emerald-solwezi',
    title: 'Tecno Camon 30 Pro 5G 256GB / 12GB RAM — Emerald Black',
    description:
      'Brand-new Tecno Camon 30 Pro 5G with Sony IMX890 50MP OIS night-portrait camera, 144Hz AMOLED screen, 70W Ultra Charge, and 5000mAh battery. Full 12-month local warranty and Zachi Desk inspection.',
    districtCode: 'SOLWEZI',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 820_000,
    minOfferNgwee: 750_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-electronics-tecno-camon-30-pro-5g-256gb.jpg',
  },
  {
    slug: 'xiaomi-redmi-note-13-pro-5g-256gb-kalumbila',
    title: 'Xiaomi Redmi Note 13 Pro 5G 256GB / 8GB RAM — Midnight Black',
    description:
      'New Xiaomi Redmi Note 13 Pro 5G featuring 200MP OIS main camera, 1.5K 120Hz AMOLED display with Gorilla Glass Victus, and 67W turbo charging. Dual SIM unlocked for all Zambian networks.',
    districtCode: 'KALUMBILA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 745_000,
    quantityAvailable: 4,
    imageUrl: '/images/catalog/pro-electronics-xiaomi-redmi-note-13-pro-5g-256gb.jpg',
    useAdminSeller: true,
  },

  // Tablets (2 unique models)
  {
    slug: 'apple-ipad-10th-gen-64gb-wifi-silver-solwezi',
    title: 'Apple iPad 10th Gen (10.9-Inch) 64GB Wi-Fi — Silver',
    description:
      'Sleek 10.9" Liquid Retina Apple iPad 10th Generation with A14 Bionic chip, USB-C, landscape 12MP webcam, and all-day battery. Great for university study, Zoom meetings, and field engineering drawings.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 1_180_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-apple-ipad-10th-gen-64gb-wi-fi-silver.jpg',
  },
  {
    slug: 'samsung-galaxy-tab-a9-plus-11-inch-128gb-lte-manyama',
    title: 'Samsung Galaxy Tab A9+ 11-Inch 128GB LTE (SIM Card Ready)',
    description:
      'Samsung Galaxy Tab A9+ 11" 90Hz tablet with 4G LTE SIM slot (works directly with MTN/Airtel/Zamtel), 8GB RAM, 128GB expandable storage, and quad Dolby Atmos speakers.',
    districtCode: 'MANYAMA',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 695_000,
    minOfferNgwee: 630_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-samsung-galaxy-tab-a9-11-inch-128gb-lte.jpg',
    useAdminSeller: true,
  },

  // Laptops (5 unique models)
  {
    slug: 'apple-macbook-air-m2-13-inch-256gb-midnight-solwezi',
    title: 'Apple MacBook Air M2 13.6-Inch 8GB / 256GB SSD — Midnight',
    description:
      'Ultra-thin Apple MacBook Air powered by M2 silicon, 18-hour battery life (ideal through ZESCO load shedding), MagSafe 3 fast charging, and Liquid Retina display. Inspectable at Zachi Desk.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'like_new',
    priceNgwee: 2_450_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-apple-macbook-air-m2-13-inch-8gb-256gb-midnight.jpg',
  },
  {
    slug: 'dell-latitude-5420-core-i7-16gb-512gb-nvme-manyama',
    title: 'Dell Latitude 5420 Intel Core i7 16GB RAM / 512GB NVMe SSD',
    description:
      'Enterprise-grade Dell Latitude 5420 14" Full HD IPS laptop with 11th-Gen Core i7, 16GB DDR4 RAM, 512GB NVMe SSD, backlit keyboard, Thunderbolt 4, and Windows 11 Pro licensed.',
    districtCode: 'MANYAMA',
    listingType: 'fixed_price',
    condition: 'like_new',
    priceNgwee: 1_390_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-dell-latitude-5420-core-i7-16gb-512gb-nvme.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'lenovo-thinkpad-t14-gen-2-ryzen-5-pro-16gb-kalumbila',
    title: 'Lenovo ThinkPad T14 Gen 2 AMD Ryzen 5 Pro 16GB / 512GB SSD',
    description:
      'Rugged MIL-STD tested Lenovo ThinkPad T14 Gen 2 built for mine-site engineers and business executives. Spill-resistant backlit keyboard, fingerprint reader, and long battery endurance.',
    districtCode: 'KALUMBILA',
    listingType: 'offer_enabled',
    condition: 'like_new',
    priceNgwee: 1_260_000,
    minOfferNgwee: 1_150_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-lenovo-thinkpad-t14-gen-2-ryzen-5-pro-16gb.jpg',
  },
  {
    slug: 'hp-probook-450-g9-core-i5-16gb-512gb-solwezi',
    title: 'HP ProBook 450 G9 Core i5-1235U 16GB RAM / 512GB SSD (15.6")',
    description:
      '15.6" HP ProBook 450 G9 with full numeric keypad, 12th-Gen Intel Core i5, 16GB RAM, fast 512GB SSD, and aluminum chassis. Perfect for accounting, Pastel/QuickBooks, and office teams.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 1_420_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-hp-probook-450-g9-core-i5-16gb-ram-512gb-ssd.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'acer-aspire-5-15-6-core-i3-8gb-256gb-ssd-solwezi',
    title: 'Acer Aspire 5 15.6" Full HD Core i3 8GB RAM / 256GB SSD',
    description:
      'Reliable everyday 15.6" Acer Aspire 5 laptop for university students, remote work, and small businesses. Clean Windows 11 installation, HDMI, USB-C, and original charger included.',
    districtCode: 'SOLWEZI',
    listingType: 'auction_bid',
    condition: 'like_new',
    priceNgwee: 890_000,
    startingBidNgwee: 720_000,
    bidIncrementNgwee: 25_000,
    quantityAvailable: 1,
    imageUrl: '/images/catalog/pro-electronics-acer-aspire-5-15-6-core-i3-8gb-256gb-ssd.jpg',
  },

  // Printers, Networking, Monitors, Camera & CCTV (8 unique items)
  {
    slug: 'epson-ecotank-l3250-wifi-all-in-one-printer-solwezi',
    title: 'Epson EcoTank L3250 Wi-Fi All-in-One Colour Ink Tank Printer',
    description:
      'Ultra-low-cost printing, scanning & copying over Wi-Fi Direct and smartphone app. Includes full set of genuine Epson 003 ink bottles (up to 4,500 black / 7,500 colour pages).',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 540_000,
    quantityAvailable: 4,
    imageUrl: '/images/catalog/pro-electronics-epson-ecotank-l3250-wi-fi-all-in-one-tank-printe.jpg',
  },
  {
    slug: 'hp-laserjet-pro-m404dn-mono-duplex-printer-manyama',
    title: 'HP LaserJet Pro M404dn High-Speed Mono Duplex Office Printer',
    description:
      'Heavy-duty 38 ppm monochrome laser printer with automatic two-sided printing and Gigabit Ethernet networking. Built for busy Solwezi/Manyama contractor & clinic offices.',
    districtCode: 'MANYAMA',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 780_000,
    minOfferNgwee: 700_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-hp-laserjet-pro-m404dn-mono-duplex-printer.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'starlink-standard-kit-gen-3-satellite-internet-solwezi',
    title: 'Starlink Standard Kit (Gen 3) High-Speed Satellite Internet',
    description:
      'Brand-new sealed Starlink Gen 3 Kit with Wi-Fi 6 router, kickstand dish, and 15m cable. Delivers 150–250 Mbps anywhere in Solwezi, Manyama, Kalumbila, farms, or remote exploration camps.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 1_290_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-starlink-standard-kit-gen-3-satellite-internet.jpg',
  },
  {
    slug: 'tp-link-archer-mr600-4g-lte-sim-wifi-router-kalumbila',
    title: 'TP-Link Archer MR600 4G+ Cat6 Unlocked SIM Wi-Fi Router',
    description:
      'Dual-band AC1200 4G+ LTE router — simply insert any MTN, Airtel, or Zamtel SIM card for fast home/office Wi-Fi up to 300 Mbps with 4 Gigabit LAN ports.',
    districtCode: 'KALUMBILA',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 325_000,
    quantityAvailable: 5,
    imageUrl: '/images/catalog/pro-electronics-tp-link-archer-mr600-4g-lte-sim-wi-fi-router.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'dell-24-inch-p2422h-ips-full-hd-office-monitor-solwezi',
    title: 'Dell 24-Inch P2422H IPS Full HD Adjustable Office Monitor',
    description:
      'Crisp 24" IPS anti-glare monitor with ComfortView Plus low blue light, height/pivot/tilt ergonomic stand, HDMI, DisplayPort, VGA, and built-in 4-port USB hub.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 445_000,
    quantityAvailable: 4,
    imageUrl: '/images/catalog/pro-electronics-dell-24-inch-p2422h-ips-full-hd-office-monitor.jpg',
  },
  {
    slug: 'samsung-27-inch-curved-75hz-full-hd-monitor-manyama',
    title: 'Samsung 27-Inch Curved 1800R 75Hz Full HD Monitor',
    description:
      'Immersive 27-inch Samsung 1800R curved display with AMD FreeSync, Eye Saver mode, HDMI & VGA inputs. Ideal for CAD design, spreadsheets, and multimedia.',
    districtCode: 'MANYAMA',
    listingType: 'offer_enabled',
    condition: 'new',
    priceNgwee: 560_000,
    minOfferNgwee: 500_000,
    quantityAvailable: 2,
    imageUrl: '/images/catalog/pro-electronics-samsung-27-inch-curved-75hz-monitor-full-hd.jpg',
    useAdminSeller: true,
  },
  {
    slug: 'canon-eos-2000d-dslr-camera-18-55mm-lens-solwezi',
    title: 'Canon EOS 2000D 24.1MP DSLR Camera + 18-55mm IS II Lens Kit',
    description:
      'Complete Canon EOS 2000D DSLR kit with 18-55mm lens, Wi-Fi/NFC smartphone transfer, carry bag, battery & charger. Great for weddings, events, and real-estate photography.',
    districtCode: 'SOLWEZI',
    listingType: 'auction_bid',
    condition: 'like_new',
    priceNgwee: 1_120_000,
    startingBidNgwee: 920_000,
    bidIncrementNgwee: 30_000,
    quantityAvailable: 1,
    imageUrl: '/images/catalog/pro-electronics-canon-eos-2000d-dslr-camera-18-55mm-lens.jpg',
  },
  {
    slug: 'hikvision-4-channel-1080p-cctv-kit-4-cameras-1tb-solwezi',
    title: 'Hikvision 4-Channel 1080p CCTV Security Kit (4 Cameras + 1TB HDD)',
    description:
      'Complete home & shop CCTV surveillance bundle: 4 weatherproof IP66 night-vision cameras, 4CH Hikvision DVR with 1TB hard drive, cables, power supply, and Hik-Connect phone viewing.',
    districtCode: 'SOLWEZI',
    listingType: 'fixed_price',
    condition: 'new',
    priceNgwee: 680_000,
    quantityAvailable: 3,
    imageUrl: '/images/catalog/pro-electronics-hikvision-4-channel-1080p-cctv-kit-4-cameras-1tb.jpg',
    useAdminSeller: true,
  },
];

async function run() {
  // 1. Verify every image file exists on disk before writing to DB
  for (const item of ELECTRONICS_CATALOG) {
    const absPath = path.join(WEB_PUBLIC_DIR, item.imageUrl.replace(/^\//, ''));
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing verified image on disk: ${absPath}`);
    }
  }

  const catRes = await query<{ id: string }>(`SELECT id FROM categories WHERE slug = 'electronics' LIMIT 1`);
  const categoryId = catRes.rows[0]?.id;
  if (!categoryId) throw new Error('Category "electronics" not found.');

  const distRes = await query<{ id: string; code: string }>(`SELECT id, code FROM districts`);
  const distByCode = new Map(distRes.rows.map((d) => [d.code, d.id]));

  const pickupRes = await query<{ id: string; district_id: string }>(
    `SELECT id, district_id FROM pickup_points WHERE is_active = TRUE ORDER BY created_at ASC LIMIT 1`
  );
  const defaultPickupId = pickupRes.rows[0]?.id ?? null;

  const sellerRes = await query<{ id: string; email: string }>(
    `SELECT id, email FROM users WHERE email IN ('seller@synthetic.zambid.local', 'admin@zambid.local')`
  );
  const sellerUser = sellerRes.rows.find((u) => u.email === 'seller@synthetic.zambid.local') ?? sellerRes.rows[0];
  const adminUser = sellerRes.rows.find((u) => u.email === 'admin@zambid.local') ?? sellerUser;
  if (!sellerUser) throw new Error('No verified seller user found in DB.');

  let upsertedCount = 0;

  for (const item of ELECTRONICS_CATALOG) {
    const districtId = distByCode.get(item.districtCode) ?? distByCode.get('SOLWEZI');
    if (!districtId) continue;
    const ownerId = item.useAdminSeller && adminUser ? adminUser.id : sellerUser.id;
    const auctionEndsAt =
      item.listingType === 'auction_bid' ? new Date(Date.now() + 72 * 60 * 60 * 1000) : null;

    const upsertRes = await query<{ id: string }>(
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

    const listingId = upsertRes.rows[0]!.id;

    // Idempotently ensure sort_order = 0 points to the exact unique verified photo
    const existingMedia = await query<{ id: string }>(
      `SELECT id FROM listing_media WHERE listing_id = $1 AND sort_order = 0 LIMIT 1`,
      [listingId]
    );
    if (existingMedia.rows[0]) {
      await query(
        `UPDATE listing_media SET url = $1, alt_text = $2 WHERE id = $3`,
        [item.imageUrl, item.title, existingMedia.rows[0].id]
      );
    } else {
      await query(
        `INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`,
        [listingId, item.imageUrl, item.title]
      );
    }

    upsertedCount += 1;
  }

  const totalActiveRes = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     WHERE c.slug = 'electronics' AND l.status = 'active'`
  );

  console.log(`[seedMoreElectronics] Upserted ${upsertedCount} verified Electronics listings (100% unique on-disk photos).`);
  console.log(`[seedMoreElectronics] Total active Electronics listings now: ${totalActiveRes.rows[0]?.cnt}`);
}

run()
  .catch((err) => {
    console.error('[seedMoreElectronics] failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
