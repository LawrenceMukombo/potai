import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../../../web/public');

interface FlickrItem {
  title: string;
  link: string;
  media: { m: string };
}

const usedFlickrLinks = new Set<string>();
const tagCache = new Map<string, FlickrItem[]>();

async function searchFlickr(tags: string, requireAll = true): Promise<FlickrItem[]> {
  const key = `${requireAll ? 'all' : 'any'}:${tags}`;
  if (tagCache.has(key)) return tagCache.get(key)!;
  const url = `https://www.flickr.com/services/feeds/photos_public.gne?format=json&nojsoncallback=1&tagmode=${
    requireAll ? 'all' : 'any'
  }&tags=${encodeURIComponent(tags)}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ZamBidMarketplace/1.0 (https://localhost)' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const text = await res.text();
    // Flickr occasionally has escaped single quotes \' which break strict JSON.parse
    const sanitized = text.replace(/\\'/g, "'");
    const data = JSON.parse(sanitized) as { items?: FlickrItem[] };
    const filtered = (data.items ?? []).filter((it) => {
      const t = (it.title ?? '').toLowerCase();
      if (!it.media?.m) return false;
      if (/abandoned|ruin|destroyed|slum|graffiti|meme|screenshot|diagram|map|logo|cartoon|drawing|funeral|grave/.test(t)) {
        return false;
      }
      return true;
    });
    tagCache.set(key, filtered);
    return filtered;
  } catch {
    return [];
  }
}

async function downloadFlickrPhoto(tagSets: string[], destPath: string): Promise<boolean> {
  for (const tags of tagSets) {
    let items = await searchFlickr(tags, true);
    if (items.length === 0) items = await searchFlickr(tags, false);
    for (const item of items) {
      if (usedFlickrLinks.has(item.link)) continue;
      // Upgrade thumbnail _m.jpg to high-res 1024px _b.jpg (fallback to _z.jpg or _m.jpg)
      const candidates = [
        item.media.m.replace('_m.jpg', '_b.jpg'),
        item.media.m.replace('_m.jpg', '_z.jpg'),
        item.media.m,
      ];
      for (const src of candidates) {
        try {
          const res = await fetch(src, {
            headers: { 'User-Agent': 'ZamBidMarketplace/1.0 (https://localhost)' },
            signal: AbortSignal.timeout(12000),
          });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (!ct.includes('image')) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 10000) continue;
          fs.writeFileSync(destPath, buf);
          usedFlickrLinks.add(item.link);
          return true;
        } catch {
          continue;
        }
      }
    }
  }
  return false;
}

function pickItemTagSets(title: string, categorySlug: string): string[] {
  const t = title.toLowerCase();
  // Electronics
  if (/\blaptop|probook|latitude|thinkpad|macbook|aspire\b/.test(t)) return ['laptop,computer', 'macbook,desk', 'notebook,laptop'];
  if (/\biphone|samsung galaxy|tecno|infinix|xiaomi|smartphone\b/.test(t)) return ['smartphone,mobile', 'iphone,phone', 'android,smartphone'];
  if (/\btv|qled|uhd|led tv|television\b/.test(t)) return ['television,livingroom', 'smarttv,screen', 'tv,modern'];
  if (/\bstarlink|router|lte|wifi\b/.test(t)) return ['wifi,router', 'satellite,dish', 'network,router'];
  if (/\bprinter|ecotank|laserjet\b/.test(t)) return ['printer,office', 'laser,printer'];
  if (/\bcamera|dslr|canon\b/.test(t)) return ['dslr,camera', 'canon,camera,lens'];
  if (/\bspeaker|jbl|partybox\b/.test(t)) return ['bluetooth,speaker', 'audio,speaker'];
  if (/\bheadphone|sony wh\b/.test(t)) return ['headphones,wireless', 'headphones,audio'];
  if (/\bplaystation|ps5|nintendo|switch\b/.test(t)) return ['playstation,controller', 'gaming,console'];
  if (/\bmonitor|curved\b/.test(t)) return ['monitor,desk,computer', 'computer,screen'];
  if (/\bhard drive|ssd|seagate|sandisk\b/.test(t)) return ['harddrive,storage', 'ssd,computer'];
  if (/\bcctv|security camera|hikvision|dahua\b/.test(t)) return ['cctv,camera', 'security,camera'];
  if (/\bipad|tab a9|tablet\b/.test(t)) return ['ipad,tablet', 'tablet,screen'];
  if (/\bkeyboard|mouse|logitech\b/.test(t)) return ['keyboard,mouse', 'computer,keyboard'];
  if (/\bups|voltage|breaker|transfer switch\b/.test(t)) return ['electrical,panel', 'circuit,breaker'];

  // Solar & Energy
  if (/\bsolar panel|monocrystalline|pv\b/.test(t)) return ['solar,panel,roof', 'photovoltaic,solar', 'solar,panels'];
  if (/\binverter|mppt|solar kit|solar bundle|ecoflow|bluetti|power station\b/.test(t)) return ['solar,inverter', 'solar,energy,house', 'solar,power'];
  if (/\bbattery|lifepo4|deep cycle|gel\b/.test(t)) return ['battery,storage', 'lithium,battery', 'solar,battery'];
  if (/\bgenerator|diesel|petrol generator\b/.test(t)) return ['power,generator', 'diesel,generator'];
  if (/\bwater heater|geyser\b/.test(t)) return ['solar,water,heater', 'rooftop,solar'];
  if (/\bfloodlight|bulb|led\b/.test(t)) return ['led,light,bulb', 'outdoor,floodlight'];
  if (/\bfan\b/.test(t)) return ['electric,fan', 'cooling,fan'];
  if (/\bfreezer|fridge\b/.test(t)) return ['refrigerator,kitchen', 'fridge,stainless'];

  // Home & Living
  if (/\bsofa|lounge|sectional\b/.test(t)) return ['modern,sofa,livingroom', 'couch,livingroom', 'sofa,furniture'];
  if (/\bdining table|coffee table\b/.test(t)) return ['wooden,dining,table', 'coffee,table,livingroom'];
  if (/\bmattress|bed frame|duvet|bedsheet|crib|cot\b/.test(t)) return ['modern,bedroom,bed', 'bed,linen,bedroom', 'mattress,bed'];
  if (/\bwardrobe|cabinet|tv stand|bookcase|rack\b/.test(t)) return ['wooden,cabinet,furniture', 'wardrobe,bedroom', 'bookshelf,furniture'];
  if (/\bstove|gas cylinder|oven|microwave|air fryer\b/.test(t)) return ['gas,stove,kitchen', 'modern,kitchen,oven', 'microwave,kitchen'];
  if (/\bwashing machine\b/.test(t)) return ['washing,machine,laundry', 'laundry,appliance'];
  if (/\bcookware|kettle|iron|sink\b/.test(t)) return ['cookware,pots,kitchen', 'kitchen,sink,modern', 'kettle,kitchen'];
  if (/\bcarpet|rug|curtain|chandelier\b/.test(t)) return ['livingroom,rug,interior', 'chandelier,lighting', 'curtains,livingroom'];
  if (/\bair conditioner|dispenser\b/.test(t)) return ['airconditioner,wall', 'modern,interior,room'];
  if (/\bpatio|braai|grill\b/.test(t)) return ['patio,furniture,garden', 'barbecue,grill,charcoal'];
  if (/\bwater tank|jojo|booster\b/.test(t)) return ['water,tank', 'water,pump'];

  // Hardware & Tools
  if (/\bgrinder|drill|hammer|saw|chainsaw|brush cutter\b/.test(t)) return ['power,drill,tools', 'woodworking,saw,tools', 'angle,grinder,tool', 'workshop,tools'];
  if (/\bweld|mig|arc\b/.test(t)) return ['welding,sparks,metal', 'welder,steel'];
  if (/\bcompressor|jack|washer|mixer|compactor\b/.test(t)) return ['air,compressor', 'construction,tools', 'pressure,washer'];
  if (/\bsocket|wrench|screwdriver|pliers|vise|tape|multimeter|laser\b/.test(t)) return ['wrench,tools,mechanic', 'hand,tools,workbench', 'multimeter,electronics'];
  if (/\bladder|wheelbarrow|hosepipe\b/.test(t)) return ['ladder,construction', 'wheelbarrow,garden'];
  if (/\bpaint|tile cutter\b/.test(t)) return ['paint,roller,wall', 'ceramic,tiles,floor'];
  if (/\bgate motor|electric fence|cable\b/.test(t)) return ['electrical,wire,cable', 'sliding,gate'];

  // Agriculture
  if (/\bmaize|mealie\b/.test(t)) return ['corn,maize,harvest', 'maize,grain'];
  if (/\bbeans|groundnuts\b/.test(t)) return ['beans,legumes', 'peanuts,groundnuts'];
  if (/\bhoney|beekeeping|hive\b/.test(t)) return ['honey,jar,organic', 'beekeeping,honeycomb'];
  if (/\btomatoes\b/.test(t)) return ['fresh,tomatoes,harvest', 'red,tomatoes'];
  if (/\bonions\b/.test(t)) return ['red,onions,harvest', 'onions,market'];
  if (/\bpotatoes\b/.test(t)) return ['potatoes,harvest,farm', 'sweet,potatoes'];
  if (/\beggs|incubator|poultry|broiler|layers\b/.test(t)) return ['fresh,eggs,farm', 'poultry,chickens,farm'];
  if (/\bfertilizer|seed|manure|compost\b/.test(t)) return ['farming,seedlings,soil', 'agriculture,crops'];
  if (/\bsprayer|irrigation|water pump|greenhouse|shade net\b/.test(t)) return ['irrigation,farm', 'greenhouse,vegetables'];
  if (/\bavocado|banana\b/.test(t)) return ['avocado,tree,fruit', 'banana,plantation'];
  if (/\bfish|tilapia|kapenta\b/.test(t)) return ['fresh,fish,market', 'tilapia,fish'];
  if (/\bbarbed wire|mesh|hammer mill|chaff\b/.test(t)) return ['farm,fence,rural', 'farm,machinery'];

  // Education & Books
  if (/\bcalculator|casio\b/.test(t)) return ['scientific,calculator', 'calculator,math'];
  if (/\bbook|ecz|igcse|dictionary|zica|acca|law\b/.test(t)) return ['textbooks,study,books', 'books,library,desk', 'stack,books'];
  if (/\bwhiteboard|projector|screen\b/.test(t)) return ['whiteboard,classroom', 'projector,presentation'];
  if (/\bchair|desk|filing cabinet\b/.test(t)) return ['office,chair,desk', 'study,desk,chair'];
  if (/\bpaper|laminator|binding|guillotine|stationery\b/.test(t)) return ['notebooks,stationery,school', 'office,paper,desk'];
  if (/\bbackpack\b/.test(t)) return ['backpack,school', 'laptop,backpack'];
  if (/\bguitar|keyboard piano\b/.test(t)) return ['acoustic,guitar', 'piano,keyboard'];
  if (/\bmicroscope|stethoscope|arduino\b/.test(t)) return ['microscope,laboratory', 'stethoscope,medical', 'arduino,electronics'];

  // Fashion & Apparel
  if (/\bworksuit|coverall|vest|helmet|rain suit\b/.test(t)) return ['safety,helmet,construction', 'hivis,vest,worker'];
  if (/\bboots|gumboots|hiking\b/.test(t)) return ['leather,boots,work', 'hiking,boots'];
  if (/\bchitenge|beaded|african\b/.test(t)) return ['african,fabric,textile', 'ankara,fabric,colorful'];
  if (/\bsuit|blazer|shirt\b/.test(t)) return ['mens,suit,tailored', 'dress,shirt,cotton'];
  if (/\bshoes|oxford|loafers|pumps|sneakers\b/.test(t)) return ['leather,shoes,oxford', 'running,sneakers'];
  if (/\bjeans|polo|jacket|tracksuit|dress|sleepwear|uniform|baby\b/.test(t)) return ['denim,jeans,fashion', 'clothing,boutique,fashion', 'dress,fashion'];
  if (/\bhandbag|tote|briefcase|luggage\b/.test(t)) return ['leather,handbag,fashion', 'luggage,suitcase,travel'];
  if (/\bwatch|sunglasses|belt|socks\b/.test(t)) return ['wristwatch,chronograph', 'sunglasses,aviator', 'leather,belt'];

  return [categorySlug.replace('-', ',')];
}

async function run() {
  // 1. UPGRADE ALL 18 HOUSE PHOTOS WITH CRISP REAL ESTATE PHOTOGRAPHY
  const propsDir = path.join(publicDir, 'images', 'properties');
  const houseTargets: Array<{ file: string; tags: string[] }> = [
    { file: 'house-mukuba-4bed.jpg', tags: ['realestate,luxury,house,exterior', 'modern,house,exterior,lawn', 'villa,house,exterior'] },
    { file: 'house-saviye-4bed.jpg', tags: ['realestate,house,exterior', 'modern,home,exterior,garden', 'suburban,house,exterior'] },
    { file: 'house-kabitaka-4bed.jpg', tags: ['modern,house,driveway', 'contemporary,house,exterior', 'realestate,home,exterior'] },
    { file: 'house-mushitala-4bed.jpg', tags: ['brick,house,exterior', 'family,house,exterior', 'residential,house,exterior'] },
    { file: 'house-kabitaka-3bed.jpg', tags: ['bungalow,house,exterior', 'suburban,home,garden', 'house,exterior,sunny'] },
    { file: 'house-mbonge-3bed.jpg', tags: ['house,exterior,veranda', 'modern,bungalow', 'residential,home,exterior'] },
    { file: 'house-magrade-3bed.jpg', tags: ['renovated,house,exterior', 'single,story,house', 'suburban,house'] },
    { file: 'house-manyama-3bed.jpg', tags: ['country,house,lawn', 'family,home,garden', 'bungalow,home'] },
    { file: 'flat-mushitala-2bed.jpg', tags: ['modern,apartment,building', 'townhouse,exterior', 'residential,apartments'] },
    { file: 'flat-kandundu-2bed.jpg', tags: ['duplex,house,exterior', 'modern,townhouse', 'apartment,complex,exterior'] },
    { file: 'house-weighbridge-2bed.jpg', tags: ['small,modern,house', 'cottage,house,exterior', 'two,bedroom,house'] },
    { file: 'flat-manyama-2bed.jpg', tags: ['new,apartment,building', 'condo,building,exterior', 'modern,flats'] },
    { file: 'flat-urban-1bed.jpg', tags: ['modern,apartment,livingroom', 'apartment,interior,bright', 'livingroom,sofa,modern'] },
    { file: 'cottage-messengers-1bed.jpg', tags: ['garden,cottage,exterior', 'small,house,garden', 'cozy,cottage,home'] },
    { file: 'flat-manyama-1bed.jpg', tags: ['modern,apartment,kitchen', 'clean,apartment,interior', 'kitchen,livingroom,modern'] },
    { file: 'bedsitter-kyawama.jpg', tags: ['studio,apartment,bed', 'modern,bedroom,clean', 'minimalist,bedroom'] },
    { file: 'bedsitter-town.jpg', tags: ['studio,apartment,interior', 'modern,hotel,room,bed', 'contemporary,bedroom'] },
    { file: 'bedsitter-manyama.jpg', tags: ['bright,bedroom,interior', 'cozy,studio,apartment', 'clean,bedroom,bed'] },
  ];

  let propsOk = 0;
  for (const ht of houseTargets) {
    if (await downloadFlickrPhoto(ht.tags, path.join(propsDir, ht.file))) propsOk++;
  }
  console.log(`[upgrade] upgraded ${propsOk}/${houseTargets.length} house photos`);

  // 2. UPGRADE ALL 12 SERVICE PHOTOS
  const svcDir = path.join(publicDir, 'images', 'services');
  fs.mkdirSync(svcDir, { recursive: true });
  const serviceTargets: Array<{ slug: string; file: string; tags: string[] }> = [
    { slug: 'vetted-domestic-maid-deep-cleaning-solwezi', file: 'svc-maid-cleaning.jpg', tags: ['house,cleaning', 'clean,livingroom,interior'] },
    { slug: 'full-time-live-out-housekeeper-solwezi', file: 'svc-housekeeper.jpg', tags: ['clean,kitchen,modern', 'tidy,home,interior'] },
    { slug: 'custom-carpentry-kitchen-wardrobes-solwezi', file: 'svc-carpentry.jpg', tags: ['carpentry,woodworking', 'carpenter,workshop'] },
    { slug: 'welding-sliding-gates-burglar-bars-solwezi', file: 'svc-welding.jpg', tags: ['welding,sparks', 'welder,metal'] },
    { slug: 'plumbing-borehole-geyser-repairs-solwezi', file: 'svc-plumbing.jpg', tags: ['plumber,plumbing', 'pipe,wrench,plumbing'] },
    { slug: 'certified-electrician-solar-inverter-installer-solwezi', file: 'svc-solar-electrician.jpg', tags: ['solar,panel,installation', 'electrician,wiring'] },
    { slug: 'house-painting-ceramic-tiling-solwezi', file: 'svc-painting-tiling.jpg', tags: ['house,painting,roller', 'wall,painting,interior'] },
    { slug: 'mobile-auto-mechanic-4x4-manyama-solwezi', file: 'svc-auto-mechanic.jpg', tags: ['mechanic,car,engine', 'auto,repair,garage'] },
    { slug: 'garden-landscaping-lawn-care-ssaviye-solwezi', file: 'svc-landscaping.jpg', tags: ['lawn,mowing,garden', 'garden,landscaping'] },
    { slug: 'home-tutoring-maths-science-college-solwezi', file: 'svc-tutoring.jpg', tags: ['student,studying,books', 'tutor,mathematics'] },
    { slug: 'local-moving-light-truck-hire-solwezi-manyama', file: 'svc-moving-truck.jpg', tags: ['moving,boxes,truck', 'delivery,van,cargo'] },
    { slug: 'electric-fence-gate-motor-installation-solwezi', file: 'svc-security-cctv.jpg', tags: ['cctv,security,camera', 'surveillance,camera'] },
  ];

  let svcOk = 0;
  for (const st of serviceTargets) {
    const dest = path.join(svcDir, st.file);
    if (await downloadFlickrPhoto(st.tags, dest)) {
      svcOk++;
      await pool.query(
        `UPDATE service_listings SET image_urls = $1::jsonb, updated_at = NOW() WHERE slug = $2`,
        [JSON.stringify([`/images/services/${st.file}`]), st.slug]
      );
    }
  }
  console.log(`[upgrade] upgraded ${svcOk}/${serviceTargets.length} service photos`);

  // 3. UPGRADE ALL 257 MARKETPLACE LISTINGS TO ITEM-RELEVANT REAL PHOTOS (ZERO SVG CARDS!)
  const catDir = path.join(publicDir, 'images', 'catalog');
  fs.mkdirSync(catDir, { recursive: true });

  const listingsRes = await pool.query<{
    id: string;
    slug: string;
    title: string;
    category_slug: string;
    current_url: string | null;
  }>(
    `SELECT l.id, l.slug, l.title, c.slug AS category_slug,
            (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS current_url
     FROM listings l
     INNER JOIN categories c ON c.id = l.category_id
     WHERE l.status = 'active'
     ORDER BY c.slug, l.created_at ASC, l.id ASC`
  );

  let upgradedProducts = 0;
  let keptStudio = 0;
  let sharedSameType = 0;
  const localPoolByType = new Map<string, string[]>();

  const rows = listingsRes.rows;
  for (let i = 0; i < rows.length; i += 8) {
    const batch = rows.slice(i, i + 8);
    await Promise.all(
      batch.map(async (row) => {
        if (
          row.current_url?.startsWith('/images/listings/') &&
          fs.existsSync(path.join(publicDir, row.current_url.replace(/^\//, '')))
        ) {
          keptStudio++;
          return;
        }

        const safeSlug = row.slug.replace(/[^a-z0-9-]/gi, '').slice(0, 60);
        const jpgName = `pro-${safeSlug}.jpg`;
        const jpgPath = path.join(catDir, jpgName);
        const tagSets = pickItemTagSets(row.title, row.category_slug);
        let finalUrl: string | null = null;

        if (await downloadFlickrPhoto(tagSets, jpgPath)) {
          finalUrl = `/images/catalog/${jpgName}`;
          upgradedProducts++;
          const k = tagSets[0]!;
          const arr = localPoolByType.get(k) ?? [];
          arr.push(finalUrl);
          localPoolByType.set(k, arr);
        } else {
          const sameType = localPoolByType.get(tagSets[0]!) ?? [];
          if (sameType.length > 0) {
            finalUrl = sameType[Math.floor(Math.random() * sameType.length)]!;
            sharedSameType++;
          }
        }

        if (finalUrl) {
          const existingMedia = await pool.query<{ id: string }>(
            `SELECT id FROM listing_media WHERE listing_id = $1 ORDER BY sort_order ASC LIMIT 1`,
            [row.id]
          );
          if (existingMedia.rows[0]) {
            await pool.query(`UPDATE listing_media SET url = $1 WHERE id = $2`, [finalUrl, existingMedia.rows[0].id]);
          } else {
            await pool.query(
              `INSERT INTO listing_media (listing_id, url, alt_text, sort_order) VALUES ($1, $2, $3, 0)`,
              [row.id, finalUrl, row.title]
            );
          }
        }
      })
    );
  }

  const svgCheck = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM listings l
     INNER JOIN listing_media m ON m.listing_id = l.id AND m.sort_order = 0
     WHERE l.status = 'active' AND m.url LIKE '%.svg'`
  );

  console.log(
    `[upgrade] ALL DONE! Unique Flickr photos: ${upgradedProducts} | Kept AI studio: ${keptStudio} | Item-matched local: ${sharedSameType} | Remaining SVG cards: ${svgCheck.rows[0]?.cnt ?? 0}`
  );
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
