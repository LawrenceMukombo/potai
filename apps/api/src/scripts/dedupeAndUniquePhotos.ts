import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../../../web/public');

const CATEGORY_SEARCH_TERMS: Record<string, string[]> = {
  electronics: [
    'laptop computer', 'smartphone mobile', 'television screen', 'computer monitor',
    'laser printer', 'dslr camera', 'bluetooth speaker', 'headphones audio',
    'wifi router', 'tablet ipad', 'security camera cctv', 'external hard drive',
  ],
  'solar-energy': [
    'solar panel roof', 'solar inverter', 'photovoltaic panel', 'lithium battery',
    'diesel generator', 'solar water heater', 'led floodlight', 'electric fan',
    'solar power station', 'electrical breaker box', 'wind solar energy',
  ],
  'home-living': [
    'modern sofa couch', 'wooden dining table', 'bedroom mattress', 'refrigerator kitchen',
    'gas stove oven', 'washing machine', 'microwave oven', 'cookware pots',
    'living room rug', 'patio furniture', 'water tank', 'kitchen sink',
  ],
  'hardware-tools': [
    'angle grinder tool', 'welding machine', 'air compressor', 'hammer drill',
    'circular saw', 'socket wrench set', 'hydraulic jack', 'aluminum ladder',
    'pressure washer', 'concrete mixer', 'chainsaw tool', 'paint bucket roller',
    'multimeter electrical', 'toolbox workshop',
  ],
  agriculture: [
    'white maize corn', 'dry beans legumes', 'peanuts groundnuts', 'sweet potatoes',
    'honey jar organic', 'fresh red tomatoes', 'red onions harvest', 'potatoes harvest',
    'chicken eggs farm', 'fertilizer bag farm', 'drip irrigation farm', 'water pump irrigation',
    'greenhouse farm', 'avocado tree seedling', 'tilapia fish',
  ],
  education: [
    'textbooks stack', 'scientific calculator', 'dictionary book', 'whiteboard classroom',
    'office swivel chair', 'filing cabinet', 'bookshelf library', 'office paper ream',
    'digital projector', 'school backpack', 'arduino electronics', 'acoustic guitar',
    'electronic keyboard piano', 'microscope laboratory', 'stethoscope medical',
  ],
  fashion: [
    'safety helmet vest', 'leather work boots', 'african wax fabric chitenge', 'mens formal suit',
    'dress shirt cotton', 'oxford leather shoes', 'denim jeans', 'polo shirt',
    'ladies handbag leather', 'running sneakers', 'hiking boots', 'travel luggage suitcase',
    'wristwatch chronograph', 'sunglasses aviator', 'school uniform shoes',
  ],
};

const SERVICE_QUERIES: Array<{ slug: string; query: string }> = [
  { slug: 'vetted-domestic-maid-deep-cleaning-solwezi', query: 'house cleaning living room' },
  { slug: 'full-time-live-out-housekeeper-solwezi', query: 'clean kitchen interior tidy' },
  { slug: 'custom-carpentry-kitchen-wardrobes-solwezi', query: 'carpenter woodworking workshop' },
  { slug: 'welding-sliding-gates-burglar-bars-solwezi', query: 'metal welding sparks fabrication' },
  { slug: 'plumbing-borehole-geyser-repairs-solwezi', query: 'plumber pipe wrench installation' },
  { slug: 'certified-electrician-solar-inverter-installer-solwezi', query: 'electrician solar panels installation' },
  { slug: 'house-painting-ceramic-tiling-solwezi', query: 'house painter wall roller' },
  { slug: 'mobile-auto-mechanic-4x4-manyama-solwezi', query: 'auto mechanic car engine repair' },
  { slug: 'garden-landscaping-lawn-care-ssaviye-solwezi', query: 'lawn mower garden landscaping' },
  { slug: 'home-tutoring-maths-science-college-solwezi', query: 'student studying mathematics tutor' },
  { slug: 'local-moving-light-truck-hire-solwezi-manyama', query: 'delivery truck moving boxes' },
  { slug: 'electric-fence-gate-motor-installation-solwezi', query: 'security cctv camera wall fence' },
];

async function searchWikimediaImages(term: string, limit = 8): Promise<string[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    term
  )}&gsrnamespace=6&gsrlimit=${limit}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ZamBidCatalog/1.0 (https://localhost)' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { title?: string; imageinfo?: Array<{ mime?: string; width?: number; height?: number; thumburl?: string }> }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {});
    const urls: string[] = [];
    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      const title = p.title ?? '';
      if (
        ii &&
        ii.mime === 'image/jpeg' &&
        (ii.width ?? 0) >= 400 &&
        ii.thumburl &&
        !/diagram|logo|flag|map|portrait|stamp|coin|grave|ruin|museum/i.test(title)
      ) {
        urls.push(ii.thumburl);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

async function downloadFile(url: string, destPath: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ZamBidCatalog/1.0 (https://localhost)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4000) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateUniqueProductCardSvg(title: string, category: string, priceZmw: number, index: number): string {
  const palettes = [
    ['#198A00', '#0F5C00', '#EF7D00'],
    ['#0F6B00', '#198A00', '#DE2010'],
    ['#14532D', '#166534', '#F59E0B'],
    ['#1E293B', '#0F172A', '#198A00'],
    ['#7C2D12', '#C2410C', '#198A00'],
  ];
  const [c1, c2, c3] = palettes[index % palettes.length]!;
  const safeTitle = escapeXml(title.slice(0, 44));
  const safeTitle2 = title.length > 44 ? escapeXml(title.slice(44, 86)) : '';
  const safeCat = escapeXml(category.replace(/-/g, ' ').toUpperCase());
  const priceStr = `K${Math.round(priceZmw).toLocaleString('en-US')}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="500" fill="url(#bg)"/>
  <circle cx="700" cy="90" r="140" fill="${c3}" opacity="0.22"/>
  <circle cx="110" cy="430" r="180" fill="#FFFFFF" opacity="0.06"/>
  <rect x="44" y="44" width="230" height="36" rx="18" fill="#FFFFFF" opacity="0.18"/>
  <text x="64" y="68" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="1">${safeCat}</text>
  <text x="44" y="210" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="800">${safeTitle}</text>
  ${safeTitle2 ? `<text x="44" y="252" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" opacity="0.95">${safeTitle2}</text>` : ''}
  <rect x="44" y="340" width="240" height="62" rx="16" fill="#FFFFFF"/>
  <text x="68" y="381" fill="#198A00" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="900">${priceStr}</text>
  <text x="44" y="454" fill="#FFFFFF" opacity="0.82" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">Verified Zambian Marketplace · Item #${index + 1}</text>
</svg>`;
}

async function run() {
  // 1. Safe non-destructive deduplication across listings, properties, and services
  await withTransaction(async (client) => {
    const dupListings = await client.query<{ id: string; title: string }>(
      `WITH ranked AS (
         SELECT id, title, ROW_NUMBER() OVER (PARTITION BY lower(trim(title)) ORDER BY created_at ASC, id ASC) AS rn
         FROM listings
         WHERE status = 'active'
       )
       UPDATE listings l
       SET status = 'removed', updated_at = NOW()
       FROM ranked r
       WHERE l.id = r.id AND r.rn > 1
       RETURNING l.id, l.title`
    );
    console.log(`[dedupe] soft-archived duplicate listings: ${dupListings.rowCount ?? 0}`);

    const dupProps = await client.query<{ id: string }>(
      `WITH ranked AS (
         SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(trim(title)) ORDER BY created_at ASC, id ASC) AS rn
         FROM properties
         WHERE status <> 'archived'
       )
       UPDATE properties p
       SET status = 'archived', updated_at = NOW()
       FROM ranked r
       WHERE p.id = r.id AND r.rn > 1
       RETURNING p.id`
    );
    console.log(`[dedupe] soft-archived duplicate properties: ${dupProps.rowCount ?? 0}`);

    const dupServices = await client.query<{ id: string }>(
      `WITH ranked AS (
         SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(trim(title)) ORDER BY created_at ASC, id ASC) AS rn
         FROM service_listings
         WHERE status <> 'archived'
       )
       UPDATE service_listings s
       SET status = 'archived', updated_at = NOW()
       FROM ranked r
       WHERE s.id = r.id AND r.rn > 1
       RETURNING s.id`
    );
    console.log(`[dedupe] soft-archived duplicate services: ${dupServices.rowCount ?? 0}`);
  });

  // 2. Ensure ALL 12 Services have 100% unique local photos
  const servicesDir = path.join(publicDir, 'images', 'services');
  fs.mkdirSync(servicesDir, { recursive: true });
  const usedServiceUrls = new Set<string>();

  for (let i = 0; i < SERVICE_QUERIES.length; i++) {
    const sq = SERVICE_QUERIES[i]!;
    const fileName = `service-${i + 1}-${sq.slug.slice(0, 28)}.jpg`;
    const filePath = path.join(servicesDir, fileName);
    let publicUrl = `/images/services/${fileName}`;

    if (!fs.existsSync(filePath)) {
      const candidates = await searchWikimediaImages(sq.query, 8);
      let downloaded = false;
      for (const u of candidates) {
        if (usedServiceUrls.has(u)) continue;
        if (await downloadFile(u, filePath)) {
          usedServiceUrls.add(u);
          downloaded = true;
          break;
        }
      }
      if (!downloaded) {
        const svgName = `service-${i + 1}-${sq.slug.slice(0, 28)}.svg`;
        fs.writeFileSync(
          path.join(servicesDir, svgName),
          generateUniqueProductCardSvg(sq.slug.replace(/-/g, ' '), 'Verified Service', 500, i)
        );
        publicUrl = `/images/services/${svgName}`;
      }
    }

    await pool.query(
      `UPDATE service_listings SET image_urls = $1::jsonb, updated_at = NOW() WHERE slug = $2`,
      [JSON.stringify([publicUrl]), sq.slug]
    );
  }
  console.log('[photos] all 12 services assigned unique local photos');

  // 3. Ensure ALL active Marketplace Listings have 100% unique local photos
  const catalogDir = path.join(publicDir, 'images', 'catalog');
  fs.mkdirSync(catalogDir, { recursive: true });

  const listingsRes = await pool.query<{
    id: string;
    slug: string;
    title: string;
    price_ngwee: string;
    category_slug: string;
    current_url: string | null;
  }>(
    `SELECT l.id, l.slug, l.title, l.price_ngwee::text, c.slug AS category_slug,
            (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS current_url
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     WHERE l.status = 'active'
     ORDER BY c.slug, l.created_at ASC, l.id ASC`
  );

  // Gather a pool of unique Wikimedia real product photos per category
  const globalUsedRemote = new Set<string>();
  const categoryPhotoPool: Record<string, string[]> = {};
  for (const [cat, terms] of Object.entries(CATEGORY_SEARCH_TERMS)) {
    const found: string[] = [];
    const results = await Promise.all(terms.map((t) => searchWikimediaImages(t, 6)));
    for (const arr of results) {
      for (const u of arr) {
        if (!globalUsedRemote.has(u)) {
          globalUsedRemote.add(u);
          found.push(u);
        }
      }
    }
    categoryPhotoPool[cat] = found;
    console.log(`[photos] category ${cat}: found ${found.length} unique candidate photos`);
  }

  // Keep already-unique studio photos for the first item that uses each, download unique real photos for the rest!
  const assignedPublicUrls = new Set<string>();
  const catCursor: Record<string, number> = {};
  let downloadedCount = 0;
  let svgFallbackCount = 0;

  // Process in concurrent batches of 10 for speed
  const rows = listingsRes.rows;
  for (let start = 0; start < rows.length; start += 10) {
    const batch = rows.slice(start, start + 10);
    await Promise.all(
      batch.map(async (row, offset) => {
        const idx = start + offset;
        // If current studio photo hasn't been claimed yet and exists on disk, keep it!
        if (
          row.current_url &&
          !assignedPublicUrls.has(row.current_url) &&
          fs.existsSync(path.join(publicDir, row.current_url.replace(/^\//, '')))
        ) {
          assignedPublicUrls.add(row.current_url);
          return;
        }

        const safeSlug = row.slug.replace(/[^a-z0-9-]/gi, '').slice(0, 60);
        const jpgName = `${safeSlug}.jpg`;
        const jpgPath = path.join(catalogDir, jpgName);
        let chosenUrl: string | null = null;

        if (fs.existsSync(jpgPath)) {
          chosenUrl = `/images/catalog/${jpgName}`;
        } else {
          const poolList = categoryPhotoPool[row.category_slug] ?? [];
          while ((catCursor[row.category_slug] ?? 0) < poolList.length) {
            const cur = catCursor[row.category_slug] ?? 0;
            catCursor[row.category_slug] = cur + 1;
            const remoteUrl = poolList[cur]!;
            if (await downloadFile(remoteUrl, jpgPath)) {
              chosenUrl = `/images/catalog/${jpgName}`;
              downloadedCount++;
              break;
            }
          }
        }

        if (!chosenUrl) {
          const svgName = `${safeSlug}.svg`;
          fs.writeFileSync(
            path.join(catalogDir, svgName),
            generateUniqueProductCardSvg(row.title, row.category_slug, Number(row.price_ngwee) / 100, idx)
          );
          chosenUrl = `/images/catalog/${svgName}`;
          svgFallbackCount++;
        }

        assignedPublicUrls.add(chosenUrl);

        // Upsert primary media row cleanly
        const existingMedia = await pool.query<{ id: string }>(
          `SELECT id FROM listing_media WHERE listing_id = $1 ORDER BY sort_order ASC LIMIT 1`,
          [row.id]
        );
        if (existingMedia.rows[0]) {
          await pool.query(`UPDATE listing_media SET url = $1 WHERE id = $2`, [
            chosenUrl,
            existingMedia.rows[0].id,
          ]);
        } else {
          await pool.query(
            `INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`,
            [row.id, chosenUrl, row.title]
          );
        }
      })
    );
  }

  console.log(
    `[photos] done! Active listings: ${rows.length} | Unique URLs assigned: ${assignedPublicUrls.size} | New real photos downloaded: ${downloadedCount} | Crisp studio SVG cards: ${svgFallbackCount}`
  );
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
