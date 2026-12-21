import { pool } from '../db.js';

const KEEP_VERIFIED_FILES = new Set([
  '/images/catalog/pro-electronics-hp-probook-450-g9-core-i5-16gb-ram-512gb-ssd.jpg',
  '/images/catalog/pro-electronics-dell-latitude-5420-core-i7-16gb-512gb-nvme.jpg',
  '/images/catalog/pro-electronics-lenovo-thinkpad-t14-gen-2-ryzen-5-pro-16gb.jpg',
  '/images/catalog/pro-electronics-acer-aspire-5-15-6-core-i3-8gb-256gb-ssd.jpg',
  '/images/catalog/pro-executive-laptop-workstation-manyama.jpg',
  '/images/catalog/pro-synthetic-business-laptop-i5-solwezi.jpg',
  '/images/catalog/pro-electronics-apple-macbook-air-m2-13-inch-8gb-256gb-midnight.jpg',
  '/images/catalog/pro-electronics-iphone-14-pro-256gb-deep-purple-unlocked.jpg',
  '/images/catalog/pro-electronics-samsung-galaxy-a55-5g-256gb-awesome-navy.jpg',
  '/images/catalog/pro-electronics-iphone-13-128gb-starlight-unlocked-91-battery.jpg',
  '/images/catalog/pro-electronics-samsung-galaxy-a15-128gb-blue-black-dual-sim.jpg',
  '/images/catalog/pro-electronics-xiaomi-redmi-note-13-256gb-midnight-black.jpg',
  '/images/catalog/pro-electronics-infinix-note-40-256gb-titan-gold-45w-charge.jpg',
  '/images/catalog/pro-electronics-tecno-spark-20-pro-256gb-8gb-ram-dual-sim.jpg',
  '/images/catalog/pro-electronics-hisense-43-inch-full-hd-smart-vidaa-led-tv.jpg',
  '/images/catalog/pro-electronics-hisense-65-inch-4k-uhd-qled-smart-tv.jpg',
  '/images/catalog/pro-electronics-lg-50-inch-4k-uhd-webos-smart-tv.jpg',
  '/images/catalog/pro-electronics-hp-laserjet-pro-m404dn-mono-duplex-printer.jpg',
  '/images/catalog/pro-electronics-epson-ecotank-l3250-wi-fi-all-in-one-tank-printe.jpg',
]);

async function run() {
  const archived = await pool.query(
    `UPDATE listings SET status = 'removed', updated_at = NOW()
     WHERE title ILIKE '%(Offer Test)%' AND status <> 'removed'
     RETURNING id`
  );
  console.log('[clean] Archived Offer Test listings:', archived.rowCount ?? 0);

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
