import { Router } from 'express';
import { aiChatSchema, aiSearchSchema } from '@zambid/shared';
import { query } from '../db.js';
import { verifyAccessToken } from '../security/jwt.js';

export const aiRouter = Router();

function getOptionalUserId(req: { header: (name: string) => string | undefined; cookies?: Record<string, unknown> }): string | null {
  try {
    const authHeader = req.header('authorization');
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookie = typeof req.cookies?.zambid_access === 'string' ? req.cookies.zambid_access : null;
    const token = bearer || cookie;
    if (!token) return null;
    return verifyAccessToken(token).sub ?? null;
  } catch {
    return null;
  }
}

interface ParsedIntent {
  scope: 'all' | 'marketplace' | 'real_estate' | 'services';
  districtCode: string | null;
  categoryHint: string | null;
  minPriceNgwee: number | null;
  maxPriceNgwee: number | null;
  bedrooms: number | null;
  transactionType: string | null;
  keywords: string[];
  summary: string;
}

const STOP_WORDS = new Set([
  'the', 'for', 'and', 'with', 'near', 'from', 'that', 'this', 'under', 'below', 'less', 'than',
  'over', 'above', 'more', 'need', 'want', 'find', 'show', 'looking', 'buy', 'rent', 'hire',
  'in', 'at', 'of', 'to', 'a', 'an', 'me', 'my', 'zmw', 'kwacha', 'please', 'cheap', 'best',
  'good', 'house', 'houses', 'property', 'item', 'items', 'service', 'services', 'bed', 'bedroom',
]);

function parseNaturalQuery(raw: string): ParsedIntent {
  const lower = raw.toLowerCase();

  // Detect district
  let districtCode: string | null = null;
  if (/\bsolwezi|kabitaka|mushitala|mbonge|mukuba|saviye|kyawama|messengers|kandundu|magrade|weighbridge|urban|college|kimbale\b/.test(lower)) {
    districtCode = 'SOLWEZI';
  } else if (/\bmanyama|lumwana\b/.test(lower)) {
    districtCode = 'MANYAMA';
  } else if (/\bkalumbila\b/.test(lower)) {
    districtCode = 'KALUMBILA';
  }

  // Detect scope
  let scope: ParsedIntent['scope'] = 'all';
  if (/\b(house|apartment|flat|bedsitter|studio|plot|land|farm|rent|rental|lease|bedroom|mukuba|kabitaka|saviye|mushitala|mbonge|kyawama)\b/.test(lower)) {
    scope = 'real_estate';
  } else if (/\b(maid|clean|housekeeper|carpenter|carpentry|weld|welder|plumb|plumber|electrician|paint|tiler|mechanic|garden|tutor|moving|truck|fence|cctv|hire)\b/.test(lower)) {
    scope = 'services';
  } else if (/\b(laptop|phone|tv|solar|inverter|battery|sofa|fridge|stove|drill|grinder|maize|beans|honey|eggs|book|calculator|boots|suit|chitenge|auction|bid)\b/.test(lower)) {
    scope = 'marketplace';
  }

  // Detect price bounds (e.g. "under K5000", "below 6,000", "max 15000", "above K2000")
  let maxPriceNgwee: number | null = null;
  let minPriceNgwee: number | null = null;
  const underMatch = lower.match(/(?:under|below|max|less than|<=|up to)\s*(?:k|zmw)?\s*([\d,]+)/);
  if (underMatch?.[1]) {
    maxPriceNgwee = Number(underMatch[1].replace(/,/g, '')) * 100;
  }
  const overMatch = lower.match(/(?:over|above|min|more than|>=|from)\s*(?:k|zmw)?\s*([\d,]+)/);
  if (overMatch?.[1]) {
    minPriceNgwee = Number(overMatch[1].replace(/,/g, '')) * 100;
  }

  // Detect bedrooms
  let bedrooms: number | null = null;
  const bedMatch = lower.match(/(\d)\s*(?:-|\s)?(?:bed|bedroom)/);
  if (bedMatch?.[1]) bedrooms = Number(bedMatch[1]);
  if (/\bbedsitter|studio\b/.test(lower)) bedrooms = 0;

  // Detect real estate transaction type
  let transactionType: string | null = null;
  if (/\b(for rent|rent|rental|monthly|tenant|bedsitter)\b/.test(lower)) transactionType = 'for_rent';
  else if (/\b(for sale|buy land|plot|title deed|farm)\b/.test(lower)) transactionType = 'for_sale';

  // Detect category hint
  let categoryHint: string | null = null;
  if (/\b(laptop|phone|iphone|samsung|tv|starlink|router|printer|camera|ipad|monitor)\b/.test(lower)) categoryHint = 'electronics';
  else if (/\b(solar|inverter|battery|lifepo4|panel|generator|geyser)\b/.test(lower)) categoryHint = 'solar-energy';
  else if (/\b(sofa|bed|mattress|fridge|freezer|stove|washer|table|tank|curtain)\b/.test(lower)) categoryHint = 'home-living';
  else if (/\b(drill|grinder|welder|compressor|saw|ladder|paint|cement|gate motor|cable)\b/.test(lower)) categoryHint = 'hardware-tools';
  else if (/\b(maize|beans|groundnuts|honey|eggs|tomato|onion|potato|feed|fertilizer|irrigation|fish|kapenta)\b/.test(lower)) categoryHint = 'agriculture';
  else if (/\b(ecz|igcse|book|calculator|dictionary|whiteboard|chair|projector|guitar|stethoscope)\b/.test(lower)) categoryHint = 'education';
  else if (/\b(boot|worksuit|helmet|chitenge|suit|shirt|shoe|jeans|handbag|luggage|watch|uniform)\b/.test(lower)) categoryHint = 'fashion';

  const keywords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    .slice(0, 6);

  const summaryParts: string[] = [];
  if (scope !== 'all') summaryParts.push(`Module: ${scope.replace('_', ' ')}`);
  if (districtCode) summaryParts.push(`District: ${districtCode}`);
  if (categoryHint) summaryParts.push(`Category: ${categoryHint}`);
  if (bedrooms !== null) summaryParts.push(bedrooms === 0 ? 'Bedsitter / Studio' : `${bedrooms}+ Bedrooms`);
  if (maxPriceNgwee) summaryParts.push(`Max K${Math.round(maxPriceNgwee / 100).toLocaleString('en-US')}`);
  if (minPriceNgwee) summaryParts.push(`Min K${Math.round(minPriceNgwee / 100).toLocaleString('en-US')}`);

  return {
    scope,
    districtCode,
    categoryHint,
    minPriceNgwee,
    maxPriceNgwee,
    bedrooms,
    transactionType,
    keywords,
    summary: summaryParts.length > 0 ? summaryParts.join(' · ') : 'Semantic multi-module search across Zambia',
  };
}

interface ProductFamilyRule {
  family: string;
  label: string;
  pattern: RegExp;
}

const PRODUCT_FAMILY_RULES: ProductFamilyRule[] = [
  // Electronics sub-families
  { family: 'smartphone', label: 'Smartphones', pattern: /\b(iphone|samsung galaxy|tecno|infinix|xiaomi|redmi|smartphone|phone|dual sim|5g phone)\b/i },
  { family: 'laptop', label: 'Laptops & Computers', pattern: /\b(laptop|macbook|thinkpad|probook|latitude|elitebook|notebook|chromebook|core i[3579]|ryzen)\b/i },
  { family: 'tv_display', label: 'TVs & Monitors', pattern: /\b(smart tv|qled|oled|uhd|4k tv|television|monitor|display)\b/i },
  { family: 'printer', label: 'Printers & Scanners', pattern: /\b(printer|ecotank|laserjet|inkjet|scanner|toner|photocopier)\b/i },
  { family: 'networking_tablet', label: 'Tablets & Networking', pattern: /\b(starlink|router|modem|tablet|ipad|tab a9|wifi|wi-fi)\b/i },
  // Solar & Energy sub-families
  { family: 'solar_inverter', label: 'Solar Inverters', pattern: /\b(inverter|mppt|hybrid solar|sunsynk|kva)\b/i },
  { family: 'solar_battery', label: 'Solar Batteries', pattern: /\b(lifepo4|lithium|deep cycle|gel battery|battery|kwh|100ah|200ah)\b/i },
  { family: 'solar_panel', label: 'Solar Panels', pattern: /\b(solar panel|monocrystalline|pv module|folding solar)\b/i },
  { family: 'power_station', label: 'Portable Power Stations', pattern: /\b(ecoflow|bluetti|power station|solar generator)\b/i },
  { family: 'solar_thermal', label: 'Solar Water Heaters & Pumps', pattern: /\b(water heater|geyser|borehole.*pump|solar pump|floodlight)\b/i },
  // Home & Living sub-families
  { family: 'furniture_seating', label: 'Living Room Furniture', pattern: /\b(sofa|couch|coffee table|tv stand|curtain|carpet|rug)\b/i },
  { family: 'bedroom_furniture', label: 'Bedroom & Mattresses', pattern: /\b(bed|mattress|wardrobe|pillow|duvet)\b/i },
  { family: 'cooling_appliance', label: 'Fridges & Freezers', pattern: /\b(fridge|freezer|refrigerator)\b/i },
  { family: 'kitchen_appliance', label: 'Kitchen & Cooking', pattern: /\b(stove|microwave|air fryer|kettle|cookware|gas cylinder|lpg|oven)\b/i },
  { family: 'laundry_home', label: 'Laundry & Home Care', pattern: /\b(washing machine|washer|steam iron|iron)\b/i },
  // Hardware & Tools sub-families
  { family: 'drills_grinders', label: 'Drills & Grinders', pattern: /\b(drill|grinder|hammer drill|sds|saw|cutter)\b/i },
  { family: 'welding', label: 'Welding Equipment', pattern: /\b(welder|welding|igbt|mig|mma|arc)\b/i },
  { family: 'workshop_air', label: 'Compressors & Workshop', pattern: /\b(compressor|spray gun|ladder|generator|cable|gate motor|paint|cement)\b/i },
  // Agriculture sub-families
  { family: 'farm_produce', label: 'Fresh Farm Produce', pattern: /\b(eggs|tomato|onion|potato|maize|beans|groundnuts|produce|vegetable)\b/i },
  { family: 'honey', label: 'Organic Forest Honey', pattern: /\b(honey|beeswax|apiary)\b/i },
  { family: 'agri_inputs', label: 'Feed, Fertilizer & Inputs', pattern: /\b(feed|fertilizer|compound d|urea|seed|irrigation|broiler|layers|poultry)\b/i },
  // Fashion sub-families
  { family: 'mens_fashion', label: "Men's Clothing", pattern: /\b(men'?s|gent|suit|blazer|trouser|chino|polo)\b/i },
  { family: 'womens_fashion', label: "Women's Clothing", pattern: /\b(women'?s|ladies|dress|chitenge|blouse|handbag|skirt)\b/i },
  { family: 'kids_fashion', label: "Kids' Clothing", pattern: /\b(kids'?|children|boys?|girls?|toddler|school uniform)\b/i },
  // Mining Supplies & PPE sub-families
  { family: 'mining_ppe_boots', label: 'Safety Boots & Footwear', pattern: /\b(boot|steel.?toe|gumboot|footwear)\b/i },
  { family: 'mining_ppe_wear', label: 'Hi-Vis & Worksuits', pattern: /\b(worksuit|overall|hi-?vis|reflective|vest|coverall|glove)\b/i },
  { family: 'mining_ppe_head', label: 'Helmets & Respirators', pattern: /\b(helmet|hard hat|respirator|goggle|earmuff|harness|gas detector)\b/i },
  // Education sub-families
  { family: 'study_books', label: 'Textbooks & Study Guides', pattern: /\b(ecz|igcse|textbook|book|dictionary|revision|study|university)\b/i },
  { family: 'study_gear', label: 'Calculators & Study Gear', pattern: /\b(calculator|casio|whiteboard|projector|desk|backpack|stationery)\b/i },
];

function detectProductFamily(title: string, description = ''): { family: string; label: string } | null {
  const text = `${title} ${description}`.toLowerCase();
  for (const rule of PRODUCT_FAMILY_RULES) {
    if (rule.pattern.test(text)) {
      return { family: rule.family, label: rule.label };
    }
  }
  return null;
}

function extractSignificantTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
  );
}

/**
 * GET /api/v1/ai/recommendations?listingId=...&limit=8
 * Returns AI-scored Similar Items (strictly within the same category & ranked by product family,
 * keyword similarity, district, and price proximity) or personalized "Items You May Be Interested In".
 */
aiRouter.get('/recommendations', async (req, res, next) => {
  try {
    const listingId = typeof req.query.listingId === 'string' ? req.query.listingId.trim() : '';
    const limit = Math.min(16, Math.max(1, Number(req.query.limit ?? 8)));
    const userId = getOptionalUserId(req);

    if (listingId) {
      // Strictly match ONLY active items in the EXACT SAME category (zero cross-category leakage:
      // e.g. Phone never shows Clothes, Agriculture never shows Hardware).
      const baseRes = await query<{
        id: string;
        category_id: string;
        category_slug: string;
        category_name: string;
        district_id: string;
        price_ngwee: string;
        condition: string;
        title: string;
        description: string;
      }>(
        `SELECT l.id, l.category_id, c.slug AS category_slug, c.name AS category_name,
                l.district_id, l.price_ngwee::text, l.condition, l.title, l.description
         FROM listings l
         INNER JOIN categories c ON c.id = l.category_id
         WHERE l.id = $1::uuid`,
        [listingId]
      );
      const base = baseRes.rows[0];
      if (!base) {
        res.json({ success: true, message: 'No base listing found.', data: { mode: 'similar', items: [] } });
        return;
      }

      const candidatesRes = await query<{
        id: string;
        slug: string;
        title: string;
        description: string;
        price_ngwee: string;
        listing_type: string;
        condition: string;
        category_slug: string;
        category_name: string;
        district_id: string;
        district_name: string;
        image_url: string | null;
      }>(
        `SELECT l.id, l.slug, l.title, l.description, l.price_ngwee::text, l.listing_type, l.condition,
                c.slug AS category_slug, c.name AS category_name,
                l.district_id, d.name AS district_name,
                (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
         FROM listings l
         INNER JOIN categories c ON c.id = l.category_id
         INNER JOIN districts d ON d.id = l.district_id
         WHERE l.status = 'active'
           AND l.id <> $1::uuid
           AND l.category_id = $2::uuid
         ORDER BY ABS(l.price_ngwee - $3::bigint) ASC
         LIMIT 60`,
        [base.id, base.category_id, base.price_ngwee]
      );

      const baseFamily = detectProductFamily(base.title, base.description);
      const baseTokens = extractSignificantTokens(`${base.title} ${base.description}`);
      const basePrice = Math.max(1, Number(base.price_ngwee));

      const scored = candidatesRes.rows
        .map((cand) => {
          const candFamily = detectProductFamily(cand.title, cand.description);
          const sameFamily = Boolean(baseFamily && candFamily && baseFamily.family === candFamily.family);
          const candTokens = extractSignificantTokens(`${cand.title} ${cand.description}`);
          let overlapCount = 0;
          for (const tok of candTokens) {
            if (baseTokens.has(tok)) overlapCount += 1;
          }

          const candPrice = Number(cand.price_ngwee);
          const priceRatioDiff = Math.abs(candPrice - basePrice) / basePrice;
          const sameDistrict = cand.district_id === base.district_id;
          const sameCondition = cand.condition === base.condition;

          let score = 0;
          if (sameFamily) score += 60;
          score += Math.min(35, overlapCount * 8);
          if (sameDistrict) score += 14;
          if (priceRatioDiff <= 0.35) score += 12;
          else if (priceRatioDiff <= 0.75) score += 6;
          if (sameCondition) score += 4;

          const reason = sameFamily
            ? sameDistrict
              ? `Similar ${baseFamily!.label} · ${cand.district_name}`
              : `Similar ${baseFamily!.label}`
            : sameDistrict
              ? `More in ${cand.category_name} · ${cand.district_name}`
              : `More in ${cand.category_name}`;

          return { cand, score, priceDiff: Math.abs(candPrice - basePrice), reason };
        })
        .sort((a, b) => b.score - a.score || a.priceDiff - b.priceDiff)
        .slice(0, limit);

      res.json({
        success: true,
        message: 'Similar items computed strictly within category.',
        correlationId: req.correlationId,
        data: {
          mode: 'similar',
          categorySlug: base.category_slug,
          categoryName: base.category_name,
          productFamily: baseFamily?.label ?? null,
          items: scored.map(({ cand, reason }) => ({
            id: cand.id,
            slug: cand.slug,
            title: cand.title,
            priceNgwee: Number(cand.price_ngwee),
            listingType: cand.listing_type,
            condition: cand.condition,
            categorySlug: cand.category_slug,
            categoryName: cand.category_name,
            districtName: cand.district_name,
            imageUrl: cand.image_url,
            reason,
          })),
        },
      });
      return;
    }

    // Personalized "Items You May Be Interested In"
    let preferredCategories: string[] = [];
    if (userId) {
      const prefRes = await query<{ cat: string }>(
        `SELECT DISTINCT c.slug AS cat
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         INNER JOIN listings l ON l.id = oi.listing_id
         INNER JOIN categories c ON c.id = l.category_id
         WHERE o.buyer_id = $1::uuid
         UNION
         SELECT DISTINCT category_code AS cat
         FROM saved_searches
         WHERE user_id = $1::uuid AND category_code IS NOT NULL AND category_code <> ''
         LIMIT 4`,
        [userId]
      );
      preferredCategories = prefRes.rows.map((r) => r.cat);
    }

    const recRes = await query<{
      id: string;
      slug: string;
      title: string;
      price_ngwee: string;
      listing_type: string;
      condition: string;
      category_slug: string;
      category_name: string;
      district_name: string;
      image_url: string | null;
      is_preferred: boolean;
    }>(
      `SELECT l.id, l.slug, l.title, l.price_ngwee::text, l.listing_type, l.condition,
              c.slug AS category_slug, c.name AS category_name, d.name AS district_name,
              (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url,
              (c.slug = ANY($1::text[])) AS is_preferred
       FROM listings l
       INNER JOIN categories c ON c.id = l.category_id
       INNER JOIN districts d ON d.id = l.district_id
       WHERE l.status = 'active'
       ORDER BY
         CASE WHEN c.slug = ANY($1::text[]) THEN 0 ELSE 1 END ASC,
         CASE WHEN l.listing_type IN ('auction_bid', 'offer_enabled') THEN 0 ELSE 1 END ASC,
         l.published_at DESC NULLS LAST
       LIMIT $2`,
      [preferredCategories, limit]
    );

    res.json({
      success: true,
      message: 'Personalized AI recommendations computed.',
      correlationId: req.correlationId,
      data: {
        mode: preferredCategories.length > 0 ? 'personalized' : 'trending_ai',
        items: recRes.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          priceNgwee: Number(r.price_ngwee),
          listingType: r.listing_type,
          condition: r.condition,
          categorySlug: r.category_slug,
          categoryName: r.category_name,
          districtName: r.district_name,
          imageUrl: r.image_url,
          reason: r.is_preferred
            ? `Matches your interest in ${r.category_name}`
            : r.listing_type === 'auction_bid'
              ? 'Popular Timed Auction'
              : `Top Pick in ${r.district_name}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/ai/search
 * AI Natural-Language Search across Marketplace Items, Real Estate & Land, and Services & Trades.
 */
aiRouter.post('/search', async (req, res, next) => {
  try {
    const { prompt } = aiSearchSchema.parse(req.body);
    const intent = parseNaturalQuery(prompt);

    const kwPattern = intent.keywords.length > 0 ? `%${intent.keywords[0]}%` : `%${prompt.slice(0, 40)}%`;

    // 1. Marketplace listings match
    const listingsRes =
      intent.scope === 'all' || intent.scope === 'marketplace'
        ? await query<{
            id: string;
            slug: string;
            title: string;
            price_ngwee: string;
            category_name: string;
            district_name: string;
            image_url: string | null;
          }>(
            `SELECT l.id, l.slug, l.title, l.price_ngwee::text, c.name AS category_name, d.name AS district_name,
                    (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
             FROM listings l
             INNER JOIN categories c ON c.id = l.category_id
             INNER JOIN districts d ON d.id = l.district_id
             WHERE l.status = 'active'
               AND ($1::text IS NULL OR d.code = $1)
               AND ($2::text IS NULL OR c.slug = $2)
               AND ($3::bigint IS NULL OR l.price_ngwee <= $3)
               AND ($4::bigint IS NULL OR l.price_ngwee >= $4)
               AND (l.title ILIKE $5 OR l.description ILIKE $5 OR $2::text IS NOT NULL)
             ORDER BY l.published_at DESC NULLS LAST
             LIMIT 8`,
            [intent.districtCode, intent.categoryHint, intent.maxPriceNgwee, intent.minPriceNgwee, kwPattern]
          )
        : { rows: [] };

    // 2. Real estate match
    const propsRes =
      intent.scope === 'all' || intent.scope === 'real_estate'
        ? await query<{
            id: string;
            slug: string;
            title: string;
            price_ngwee: string;
            price_period: string;
            suburb_area: string;
            image_urls: string[];
          }>(
            `SELECT p.id, p.slug, p.title, p.price_ngwee::text, p.price_period, p.suburb_area, p.image_urls
             FROM properties p
             INNER JOIN districts d ON d.id = p.district_id
             WHERE p.status IN ('active', 'under_offer')
               AND ($1::text IS NULL OR d.code = $1)
               AND ($2::text IS NULL OR p.transaction_type = $2)
               AND ($3::bigint IS NULL OR p.price_ngwee <= $3)
               AND ($4::bigint IS NULL OR p.price_ngwee >= $4)
               AND ($5::int IS NULL OR p.bedrooms = $5 OR ($5 > 0 AND p.bedrooms >= $5))
               AND (p.title ILIKE $6 OR p.suburb_area ILIKE $6 OR p.description ILIKE $6 OR $5::int IS NOT NULL OR $2::text IS NOT NULL)
             ORDER BY p.price_ngwee ASC
             LIMIT 6`,
            [
              intent.districtCode,
              intent.transactionType,
              intent.maxPriceNgwee,
              intent.minPriceNgwee,
              intent.bedrooms,
              kwPattern,
            ]
          )
        : { rows: [] };

    // 3. Services match
    const servicesRes =
      intent.scope === 'all' || intent.scope === 'services'
        ? await query<{
            id: string;
            slug: string;
            title: string;
            rate_ngwee: string;
            suburb_area: string;
            image_urls: string[];
          }>(
            `SELECT s.id, s.slug, s.title, s.rate_ngwee::text, s.suburb_area, s.image_urls
             FROM service_listings s
             INNER JOIN districts d ON d.id = s.district_id
             WHERE s.status = 'active'
               AND ($1::text IS NULL OR d.code = $1)
               AND ($2::bigint IS NULL OR s.rate_ngwee <= $2)
               AND (s.title ILIKE $3 OR s.description ILIKE $3 OR s.service_category ILIKE $3 OR s.suburb_area ILIKE $3)
             ORDER BY s.rate_ngwee ASC
             LIMIT 6`,
            [intent.districtCode, intent.maxPriceNgwee, kwPattern]
          )
        : { rows: [] };

    res.json({
      success: true,
      message: 'AI search completed.',
      correlationId: req.correlationId,
      data: {
        intent,
        listings: listingsRes.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          priceNgwee: Number(r.price_ngwee),
          categoryName: r.category_name,
          districtName: r.district_name,
          imageUrl: r.image_url,
          href: `/listings/${r.slug}`,
        })),
        properties: propsRes.rows.map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          priceNgwee: Number(p.price_ngwee),
          pricePeriod: p.price_period,
          suburbArea: p.suburb_area,
          imageUrl: Array.isArray(p.image_urls) ? (p.image_urls[0] ?? null) : null,
          href: `/real-estate/${p.slug}`,
        })),
        services: servicesRes.rows.map((s) => ({
          id: s.id,
          slug: s.slug,
          title: s.title,
          priceNgwee: Number(s.rate_ngwee),
          suburbArea: s.suburb_area,
          imageUrl: Array.isArray(s.image_urls) ? (s.image_urls[0] ?? null) : null,
          href: `/services/${s.slug}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/ai/chat
 * Grounded AI Shopping, Real Estate & Services Concierge Chatbot.
 */
aiRouter.post('/chat', async (req, res, next) => {
  try {
    const { message } = aiChatSchema.parse(req.body);
    const lower = message.toLowerCase();

    // Handle platform / trust / verification / collection desk questions directly
    if (/\b(verify|verification|kyc|nrc|sim|otp|password|reset)\b/.test(lower)) {
      res.json({
        success: true,
        message: 'AI assistant replied.',
        correlationId: req.correlationId,
        data: {
          reply:
            'To buy, sell, bid, or book services, complete SecureTrade Verification under Account → Verification: confirm your Zambian phone OTP, match SIM ownership (Airtel/MTN/Zamtel), and upload your NRC or Passport to our AES-256 encrypted vault.',
          suggestions: [
            { title: 'Open Verification & Password Center', href: '/account/verification', priceLabel: 'Account' },
          ],
        },
      });
      return;
    }

    if (/\b(zachi|collection|desk|pickup|inspect|escrow|boz|safe|scam)\b/.test(lower)) {
      res.json({
        success: true,
        message: 'AI assistant replied.',
        correlationId: req.correlationId,
        data: {
          reply:
            'High-value items (electronics, solar inverters, tools) can be physically inspected at the Zachi SecureTrade Collection Desk in Solwezi before handover. For land & houses, always verify the Certificate of Title at the Ministry of Lands / Council before releasing funds.',
          suggestions: [{ title: 'Read SecureTrade Trust Center', href: '/trust', priceLabel: 'Safety' }],
        },
      });
      return;
    }

    // Otherwise run grounded live search across listings, properties, and services
    const intent = parseNaturalQuery(message);
    const kwPattern = intent.keywords.length > 0 ? `%${intent.keywords[0]}%` : `%${message.slice(0, 36)}%`;

    const suggestions: Array<{ title: string; href: string; priceLabel: string; tag: string }> = [];

    if (intent.scope === 'real_estate' || intent.scope === 'all') {
      const pRes = await query<{ slug: string; title: string; price_ngwee: string; price_period: string }>(
        `SELECT p.slug, p.title, p.price_ngwee::text, p.price_period
         FROM properties p INNER JOIN districts d ON d.id = p.district_id
         WHERE p.status IN ('active', 'under_offer')
           AND ($1::text IS NULL OR d.code = $1)
           AND ($2::bigint IS NULL OR p.price_ngwee <= $2)
           AND ($3::int IS NULL OR p.bedrooms = $3 OR ($3 > 0 AND p.bedrooms >= $3))
           AND (p.title ILIKE $4 OR p.suburb_area ILIKE $4 OR $3::int IS NOT NULL)
         ORDER BY p.price_ngwee ASC LIMIT 3`,
        [intent.districtCode, intent.maxPriceNgwee, intent.bedrooms, kwPattern]
      );
      for (const p of pRes.rows) {
        suggestions.push({
          title: p.title,
          href: `/real-estate/${p.slug}`,
          priceLabel: `K${Math.round(Number(p.price_ngwee) / 100).toLocaleString('en-US')}${p.price_period === 'per_month' ? '/mo' : ''}`,
          tag: 'Real Estate',
        });
      }
    }

    if (intent.scope === 'services' || intent.scope === 'all') {
      const sRes = await query<{ slug: string; title: string; rate_ngwee: string }>(
        `SELECT s.slug, s.title, s.rate_ngwee::text
         FROM service_listings s INNER JOIN districts d ON d.id = s.district_id
         WHERE s.status = 'active'
           AND ($1::text IS NULL OR d.code = $1)
           AND (s.title ILIKE $2 OR s.description ILIKE $2 OR s.service_category ILIKE $2)
         ORDER BY s.rate_ngwee ASC LIMIT 3`,
        [intent.districtCode, kwPattern]
      );
      for (const s of sRes.rows) {
        suggestions.push({
          title: s.title,
          href: `/services/${s.slug}`,
          priceLabel: `From K${Math.round(Number(s.rate_ngwee) / 100).toLocaleString('en-US')}`,
          tag: 'Service',
        });
      }
    }

    if (intent.scope === 'marketplace' || intent.scope === 'all') {
      const lRes = await query<{ slug: string; title: string; price_ngwee: string }>(
        `SELECT l.slug, l.title, l.price_ngwee::text
         FROM listings l
         INNER JOIN categories c ON c.id = l.category_id
         INNER JOIN districts d ON d.id = l.district_id
         WHERE l.status = 'active'
           AND ($1::text IS NULL OR d.code = $1)
           AND ($2::text IS NULL OR c.slug = $2)
           AND ($3::bigint IS NULL OR l.price_ngwee <= $3)
           AND (l.title ILIKE $4 OR l.description ILIKE $4 OR $2::text IS NOT NULL)
         ORDER BY l.published_at DESC NULLS LAST LIMIT 3`,
        [intent.districtCode, intent.categoryHint, intent.maxPriceNgwee, kwPattern]
      );
      for (const l of lRes.rows) {
        suggestions.push({
          title: l.title,
          href: `/listings/${l.slug}`,
          priceLabel: `K${Math.round(Number(l.price_ngwee) / 100).toLocaleString('en-US')}`,
          tag: 'Marketplace',
        });
      }
    }

    const reply =
      suggestions.length > 0
        ? `I searched our live Zambian catalogue (${intent.summary}) and found ${suggestions.length} top matches for you. Tap any card below to view details, or save your search to get instant alerts!`
        : `I checked our live listings (${intent.summary}) and didn't find an exact match yet. Try broadening your price or district, or click "Save This Search" on Browse/Real Estate to get notified automatically as soon as one is posted!`;

    res.json({
      success: true,
      message: 'AI assistant replied.',
      correlationId: req.correlationId,
      data: { reply, intentSummary: intent.summary, suggestions: suggestions.slice(0, 5) },
    });
  } catch (err) {
    next(err);
  }
});
