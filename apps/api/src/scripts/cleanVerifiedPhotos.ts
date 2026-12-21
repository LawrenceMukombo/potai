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

const KEEP_VERIFIED_FILES = new Set(Object.values(VERIFIED_LISTING_PHOTOS));

async function run() {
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
    if (!row) continue;
    if (row.url === url) continue;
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

  // 4. Ensure remaining active listings use crisp verified studio photography
  const rows = await pool.query<{
    id: string;
    title: string;
    cat: string;
    media_id: string | null;
    url: string | null;
  }>(
    `SELECT l.id, l.title, c.slug AS cat, m.id AS media_id, m.url
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     LEFT JOIN listing_media m ON m.listing_id = l.id AND m.sort_order = 0
     WHERE l.status = 'active'`
  );

  let cleaned = 0;
  for (const r of rows.rows) {
    if (r.url && (KEEP_VERIFIED_FILES.has(r.url) || r.url.startsWith('/images/listings/'))) continue;
    const t = r.title.toLowerCase();
    let studioUrl = '/images/listings/business-laptop-i5.jpg';

    if (r.cat === 'solar-energy') {
      studioUrl = /battery|lifepo4|gel|power station|ecoflow|bluetti/.test(t)
        ? '/images/listings/lithium-battery-48v.jpg'
        : '/images/listings/solar-inverter-5kva.jpg';
    } else if (r.cat === 'electronics') {
      studioUrl = /monitor|tv|screen|projector/.test(t)
        ? '/images/listings/smart-tv-55inch.jpg'
        : /phone|tablet|ipad|watch|speaker|headphone|camera|router|starlink|ups|cctv|drive|ssd|playstation|nintendo/.test(t)
          ? '/images/listings/smartphone-5g.jpg'
          : '/images/listings/business-laptop-i5.jpg';
    } else if (r.cat === 'home-living') {
      studioUrl = /table|desk|wardrobe|cabinet|tv stand|bookcase|rack/.test(t)
        ? '/images/listings/timber-study-desk.jpg'
        : '/images/listings/three-seater-sofa.jpg';
    } else if (r.cat === 'hardware-tools') {
      studioUrl = '/images/listings/cordless-drill-kit.jpg';
    } else if (r.cat === 'agriculture') {
      studioUrl = '/images/listings/fresh-farm-eggs.jpg';
    } else if (r.cat === 'education') {
      studioUrl = /chair|desk|bookcase|cabinet/.test(t)
        ? '/images/listings/timber-study-desk.jpg'
        : '/images/listings/business-laptop-i5.jpg';
    } else if (r.cat === 'fashion') {
      studioUrl = '/images/listings/safety-boots-tan.jpg';
    }

    if (r.media_id) {
      await pool.query('UPDATE listing_media SET url = $1 WHERE id = $2', [studioUrl, r.media_id]);
    } else {
      await pool.query(
        'INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)',
        [r.id, studioUrl, r.title]
      );
    }
    cleaned++;
  }

  console.log('[clean] Replaced unverified Flickr photos with crisp verified studio photography:', cleaned);
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
