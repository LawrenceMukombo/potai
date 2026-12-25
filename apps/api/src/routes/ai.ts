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
  suburbHint: string | null;
  categoryHint: string | null;
  minPriceNgwee: number | null;
  maxPriceNgwee: number | null;
  bedrooms: number | null;
  transactionType: string | null;
  hasBorehole: boolean;
  hasSolarBackup: boolean;
  hasWallFence: boolean;
  sortMode: 'relevance' | 'cheapest' | 'premium';
  isStatsQuery: boolean;
  keywords: string[];
  summary: string;
}

const KNOWN_SUBURBS = [
  'kabitaka', 'mushitala', 'mukuba', 'mbonge', 'saviye', 'kandundu', 'magrade',
  'kyawama', 'messengers', 'weighbridge', 'kimbale', 'urban', 'college', 'town',
  'manyama', 'lumwana', 'kalumbila',
];

const STOP_WORDS = new Set([
  'the', 'for', 'and', 'with', 'near', 'from', 'that', 'this', 'under', 'below', 'less', 'than',
  'over', 'above', 'more', 'need', 'want', 'find', 'show', 'looking', 'buy', 'rent', 'hire',
  'in', 'at', 'of', 'to', 'a', 'an', 'me', 'my', 'zmw', 'kwacha', 'please', 'cheap', 'cheapest',
  'best', 'good', 'house', 'houses', 'property', 'properties', 'item', 'items', 'service',
  'services', 'bed', 'bedroom', 'bedrooms', 'what', 'about', 'can', 'you', 'give', 'tell',
  'how', 'much', 'many', 'are', 'there', 'any', 'some', 'available', 'price', 'prices', 'cost',
  'average', 'compare', 'options', 'instead', 'make', 'only', 'also', 'ones', 'one', 'affordable',
]);

function parseNaturalQuery(raw: string): ParsedIntent {
  const lower = raw.toLowerCase();

  // Detect specific suburb
  let suburbHint: string | null = null;
  for (const sub of KNOWN_SUBURBS) {
    if (new RegExp(`\\b${sub}\\b`, 'i').test(lower)) {
      suburbHint = sub.charAt(0).toUpperCase() + sub.slice(1);
      break;
    }
  }

  // Detect district
  let districtCode: string | null = null;
  if (/\bsolwezi|kabitaka|mushitala|mbonge|mukuba|saviye|kyawama|messengers|kandundu|magrade|weighbridge|urban|college|kimbale|town\b/.test(lower)) {
    districtCode = 'SOLWEZI';
  } else if (/\bmanyama|lumwana\b/.test(lower)) {
    districtCode = 'MANYAMA';
  } else if (/\bkalumbila\b/.test(lower)) {
    districtCode = 'KALUMBILA';
  }

  // Detect scope
  let scope: ParsedIntent['scope'] = 'all';
  if (/\b(house|houses|apartment|flat|bedsitter|studio|plot|land|farm|rent|rental|lease|bedroom|suburb|borehole|wall fence|title deed|mukuba|kabitaka|saviye|mushitala|mbonge|kyawama|kimbale|kandundu|magrade|messengers|weighbridge)\b/.test(lower)) {
    scope = 'real_estate';
  } else if (/\b(maid|clean|cleaner|housekeeper|carpenter|carpentry|weld|welder|plumb|plumber|electrician|paint|painter|tiler|mechanic|garden|gardener|tutor|moving|truck|fence|cctv|hire|artisan|tradesman|handyman)\b/.test(lower)) {
    scope = 'services';
  } else if (/\b(laptop|macbook|phone|iphone|samsung|tecno|infinix|tv|printer|solar|inverter|battery|lifepo4|panel|zesco|load shedding|sofa|fridge|freezer|stove|washer|drill|grinder|compressor|maize|beans|honey|eggs|produce|feed|fertilizer|book|calculator|ppe|helmet|boots|worksuit|mining|clothes|clothing|fashion|shirt|dress|chitenge|suit|kids|men|women|auction|bid)\b/.test(lower)) {
    scope = 'marketplace';
  }

  // Detect price bounds (supports "under K5000", "below 6,000", "max K15k", "between 2000 and 5000", "budget 3000")
  let maxPriceNgwee: number | null = null;
  let minPriceNgwee: number | null = null;
  const parseZmwNumber = (numStr: string, hasK: boolean) => {
    const base = Number(numStr.replace(/,/g, ''));
    return Math.round((hasK ? base * 1000 : base) * 100);
  };

  const betweenMatch = lower.match(/between\s*(?:k|zmw)?\s*([\d,]+)(k)?\s*(?:and|to|-)\s*(?:k|zmw)?\s*([\d,]+)(k)?/);
  if (betweenMatch?.[1] && betweenMatch[3]) {
    minPriceNgwee = parseZmwNumber(betweenMatch[1], Boolean(betweenMatch[2]));
    maxPriceNgwee = parseZmwNumber(betweenMatch[3], Boolean(betweenMatch[4]));
  } else {
    const underMatch = lower.match(/(?:under|below|max|less than|<=|up to|budget|around)\s*(?:k|zmw)?\s*([\d,]+)(k)?/);
    if (underMatch?.[1]) {
      maxPriceNgwee = parseZmwNumber(underMatch[1], Boolean(underMatch[2]));
    }
    const overMatch = lower.match(/(?:over|above|min|more than|>=|from)\s*(?:k|zmw)?\s*([\d,]+)(k)?/);
    if (overMatch?.[1]) {
      minPriceNgwee = parseZmwNumber(overMatch[1], Boolean(overMatch[2]));
    }
  }

  // Detect bedrooms
  let bedrooms: number | null = null;
  const bedMatch = lower.match(/(\d)\s*(?:-|\s)?(?:bed|bedroom)/);
  if (bedMatch?.[1]) bedrooms = Number(bedMatch[1]);
  if (/\bbedsitter|studio\b/.test(lower)) bedrooms = 0;

  // Detect real estate transaction type & amenities
  let transactionType: string | null = null;
  if (/\b(for rent|rent|rental|monthly|tenant|bedsitter)\b/.test(lower)) transactionType = 'for_rent';
  else if (/\b(for sale|buy land|buy a house|plot|title deed|farm)\b/.test(lower)) transactionType = 'for_sale';

  const hasBorehole = /\bborehole|water tank\b/.test(lower);
  const hasSolarBackup = /\bsolar backup|with solar|solar power|backup power\b/.test(lower);
  const hasWallFence = /\bwall fence|fenced|perimeter wall\b/.test(lower);

  // Detect sort / analytics intent
  let sortMode: ParsedIntent['sortMode'] = 'relevance';
  if (/\b(cheap|cheapest|lowest|budget|affordable|cheaper)\b/.test(lower)) sortMode = 'cheapest';
  else if (/\b(executive|luxury|premium|highest|most expensive|high-cost|high cost)\b/.test(lower)) sortMode = 'premium';

  const isStatsQuery = /\b(average|avg|how much|price range|how many|market|compare suburbs|cost of living|typical rent|statistics|stats)\b/.test(lower);

  // Detect category hint across all 8 Potai categories
  let categoryHint: string | null = null;
  if (/\b(laptop|macbook|thinkpad|probook|phone|iphone|samsung|tecno|infinix|xiaomi|tv|television|starlink|router|printer|camera|ipad|monitor|electronics)\b/.test(lower)) categoryHint = 'electronics';
  else if (/\b(solar|inverter|battery|lifepo4|panel|generator|geyser|load shedding|zesco|ecoflow|bluetti)\b/.test(lower)) categoryHint = 'solar-energy';
  else if (/\b(sofa|bed|mattress|fridge|freezer|stove|washer|washing machine|table|curtain|appliance|kitchen|furniture)\b/.test(lower)) categoryHint = 'home-living';
  else if (/\b(drill|grinder|welder|welding|compressor|saw|ladder|paint|cement|gate motor|cable|hardware|tools)\b/.test(lower)) categoryHint = 'hardware-tools';
  else if (/\b(maize|beans|groundnuts|honey|eggs|tomato|onion|potato|feed|fertilizer|irrigation|fish|kapenta|agriculture|farm produce)\b/.test(lower)) categoryHint = 'agriculture';
  else if (/\b(ecz|igcse|book|books|textbook|calculator|dictionary|whiteboard|projector|education|school|university|study)\b/.test(lower)) categoryHint = 'education';
  else if (/\b(ppe|safety boot|steel toe|hard hat|helmet|worksuit|hi-?vis|mining|respirator|coverall)\b/.test(lower)) categoryHint = 'mining-supplies';
  else if (/\b(chitenge|suit|shirt|shoe|jeans|handbag|clothes|clothing|fashion|dress|men'?s|women'?s|kids'?|apparel)\b/.test(lower)) categoryHint = 'fashion';

  const keywords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    .slice(0, 8);

  const summaryParts: string[] = [];
  if (scope !== 'all') summaryParts.push(scope === 'real_estate' ? 'Real Estate' : scope === 'services' ? 'Services' : 'Marketplace');
  if (suburbHint) summaryParts.push(suburbHint);
  else if (districtCode) summaryParts.push(districtCode.charAt(0) + districtCode.slice(1).toLowerCase());
  if (categoryHint) summaryParts.push(categoryHint.replace('-', ' '));
  if (bedrooms !== null) summaryParts.push(bedrooms === 0 ? 'Bedsitter' : `${bedrooms}+ Bed`);
  if (maxPriceNgwee) summaryParts.push(`≤ K${Math.round(maxPriceNgwee / 100).toLocaleString('en-US')}`);
  if (minPriceNgwee) summaryParts.push(`≥ K${Math.round(minPriceNgwee / 100).toLocaleString('en-US')}`);
  if (hasBorehole) summaryParts.push('Borehole');
  if (hasSolarBackup) summaryParts.push('Solar');
  if (hasWallFence) summaryParts.push('Wall Fence');
  if (sortMode === 'cheapest') summaryParts.push('Cheapest First');
  else if (sortMode === 'premium') summaryParts.push('Executive / Premium');

  return {
    scope,
    districtCode,
    suburbHint,
    categoryHint,
    minPriceNgwee,
    maxPriceNgwee,
    bedrooms,
    transactionType,
    hasBorehole,
    hasSolarBackup,
    hasWallFence,
    sortMode,
    isStatsQuery,
    keywords,
    summary: summaryParts.length > 0 ? summaryParts.join(' · ') : 'Live North-Western Province search',
  };
}

function mergeConversationalIntent(
  current: ParsedIntent,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  rawCurrentMessage: string
): ParsedIntent {
  const lower = rawCurrentMessage.toLowerCase();
  const isRefinement =
    history.length > 0 &&
    (current.scope === 'all' ||
      /\b(cheaper|instead|what about|also|make it|only|more|another|with borehole|with solar|with fence|under k|below k|in manyama|in solwezi|in kalumbila)\b/.test(
        lower
      ));

  if (!isRefinement) return current;

  const prevUserMsgs = history.filter((m) => m.role === 'user').slice(-3);
  if (prevUserMsgs.length === 0) return current;

  const prevIntent = parseNaturalQuery(prevUserMsgs.map((m) => m.content).join(' '));
  const merged: ParsedIntent = {
    scope: current.scope !== 'all' ? current.scope : prevIntent.scope,
    districtCode: current.districtCode ?? prevIntent.districtCode,
    suburbHint: current.suburbHint ?? (current.districtCode && current.districtCode !== prevIntent.districtCode ? null : prevIntent.suburbHint),
    categoryHint: current.categoryHint ?? prevIntent.categoryHint,
    minPriceNgwee: current.minPriceNgwee ?? prevIntent.minPriceNgwee,
    maxPriceNgwee: current.maxPriceNgwee ?? prevIntent.maxPriceNgwee,
    bedrooms: current.bedrooms ?? prevIntent.bedrooms,
    transactionType: current.transactionType ?? prevIntent.transactionType,
    hasBorehole: current.hasBorehole || prevIntent.hasBorehole,
    hasSolarBackup: current.hasSolarBackup || prevIntent.hasSolarBackup,
    hasWallFence: current.hasWallFence || prevIntent.hasWallFence,
    sortMode: current.sortMode !== 'relevance' ? current.sortMode : prevIntent.sortMode,
    isStatsQuery: current.isStatsQuery,
    keywords: current.keywords.length > 0 ? current.keywords : prevIntent.keywords,
    summary: current.summary,
  };

  // Rebuild clean merged summary
  const parts: string[] = [];
  if (merged.scope !== 'all') parts.push(merged.scope === 'real_estate' ? 'Real Estate' : merged.scope === 'services' ? 'Services' : 'Marketplace');
  if (merged.suburbHint) parts.push(merged.suburbHint);
  else if (merged.districtCode) parts.push(merged.districtCode.charAt(0) + merged.districtCode.slice(1).toLowerCase());
  if (merged.categoryHint) parts.push(merged.categoryHint.replace('-', ' '));
  if (merged.bedrooms !== null) parts.push(merged.bedrooms === 0 ? 'Bedsitter' : `${merged.bedrooms}+ Bed`);
  if (merged.maxPriceNgwee) parts.push(`≤ K${Math.round(merged.maxPriceNgwee / 100).toLocaleString('en-US')}`);
  if (merged.hasBorehole) parts.push('Borehole');
  if (merged.hasSolarBackup) parts.push('Solar');
  if (merged.sortMode === 'cheapest') parts.push('Cheapest First');
  if (parts.length > 0) merged.summary = parts.join(' · ');

  return merged;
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
 * Intelligent, Multi-Turn Grounded AI Shopping, Real Estate & Trades Concierge.
 * Supports conversational memory, live PostGIS/PostgreSQL market pricing analytics,
 * ZESCO load-shedding solar advice, BoZ escrow/multi-seller checkout guidance, and smart fallback relaxation.
 */
aiRouter.post('/chat', async (req, res, next) => {
  try {
    const { message, history } = aiChatSchema.parse(req.body);
    const lower = message.toLowerCase().trim();

    type RichSuggestion = {
      title: string;
      href: string;
      priceLabel: string;
      tag: string;
      subtitle?: string;
      imageUrl?: string | null;
    };

    // 1. Greetings & Zambian local language warmth (Kaonde / Bemba / Nyanja / English)
    if (/^(hi|hello|hey|muli shani|mwashibukeni|bwanji|shani|good morning|good afternoon|good evening|potai)[\s!?.]*$/i.test(lower)) {
      const [countsRes] = await Promise.all([
        query<{ listings: string; properties: string; services: string }>(
          `SELECT
             (SELECT COUNT(*) FROM listings WHERE status = 'active')::text AS listings,
             (SELECT COUNT(*) FROM properties WHERE status IN ('active', 'under_offer'))::text AS properties,
             (SELECT COUNT(*) FROM service_listings WHERE status = 'active')::text AS services`
        ),
      ]);
      const c = countsRes.rows[0];
      res.json({
        success: true,
        message: 'AI assistant replied.',
        correlationId: req.correlationId,
        data: {
          reply: `Muli shani! Welcome to Potai ("Buy" in Kaonde). I'm connected live to ${c?.listings ?? 24} curated marketplace items, ${c?.properties ?? 24} Solwezi/Manyama/Kalumbila properties, and ${c?.services ?? 12} verified local trades. Tell me your budget, suburb, or what you're looking for — and I'll compare the best options for you!`,
          intentSummary: 'Welcome & Live Inventory Overview',
          suggestions: [
            { title: 'Explore Real Estate & GIS Map', href: '/real-estate', priceLabel: `${c?.properties ?? 24} Listings`, tag: 'Real Estate', subtitle: 'Solwezi · Manyama · Kalumbila' },
            { title: 'Browse Curated Marketplace', href: '/browse', priceLabel: `${c?.listings ?? 24} Flagship Items`, tag: 'Marketplace', subtitle: '8 Verified Categories' },
          ],
          followUps: [
            'Average rent in Solwezi suburbs',
            '2-bed house in Mushitala under K6000',
            'Best solar setup for ZESCO load shedding',
            'How does multi-seller escrow payment work?',
          ],
        },
      });
      return;
    }

    // 2. Verification / KYC / Password Reset guidance
    if (/\b(verify|verification|kyc|nrc|sim|otp|password|reset)\b/.test(lower)) {
      res.json({
        success: true,
        message: 'AI assistant replied.',
        correlationId: req.correlationId,
        data: {
          reply:
            'To buy, sell, bid, or book services on Potai, complete SecureTrade Verification under Account → Verification: (1) confirm your Zambian phone OTP, (2) verify SIM ownership (MTN/Airtel/Zamtel), and (3) upload your NRC or Passport to our AES-256 encrypted vault. You can also change or reset your password safely from the same portal.',
          intentSummary: 'SecureTrade KYC & Account Security',
          suggestions: [
            { title: 'Open Verification & Password Center', href: '/account/verification', priceLabel: 'Account', tag: 'Security', subtitle: 'OTP · SIM Match · NRC Vault' },
          ],
          followUps: ['How does BoZ escrow protect my money?', 'Where is the Zachi inspection desk?'],
        },
      });
      return;
    }

    // 3. BoZ Escrow, Multi-Seller Cart Checkout, Mobile Money & Zachi Inspection Desk
    if (/\b(zachi|collection|desk|pickup|inspect|escrow|boz|safe|scam|momo|airtel money|split|multi.?seller|checkout|pay)\b/.test(lower)) {
      res.json({
        success: true,
        message: 'AI assistant replied.',
        correlationId: req.correlationId,
        data: {
          reply:
            'Potai uses Bank of Zambia (BoZ) authorised Protected Escrow with MTN MoMo, Airtel Money, Zamtel Kwacha, Visa/Mastercard, and Bank EFT. In your cart, you can choose which seller(s) to pay now — or pay multiple sellers in one single payment that atomically splits into independent per-seller escrow orders with separate handover codes! High-value items can be physically inspected at the Zachi SecureTrade Desk in Solwezi before you confirm delivery and release funds.',
          intentSummary: 'BoZ Escrow & Multi-Seller Checkout Guide',
          suggestions: [
            { title: 'Open Secure Checkout', href: '/checkout', priceLabel: 'BoZ Escrow', tag: 'Payments', subtitle: 'MTN MoMo · Airtel · Multi-Seller Split' },
            { title: 'Read SecureTrade Trust Center', href: '/trust', priceLabel: 'Safety', tag: 'Protection', subtitle: 'Zachi Desk · Handover Codes' },
          ],
          followUps: ['How does SecureTrade verification work?', 'Show inspectable electronics in Solwezi'],
        },
      });
      return;
    }

    // 4. Parse current query + merge conversational history for multi-turn intelligence
    const rawIntent = parseNaturalQuery(message);
    const intent = mergeConversationalIntent(rawIntent, history, message);

    // 5. Live Real Estate Market Statistics & Suburb Comparison Advisor
    if (intent.isStatsQuery && (intent.scope === 'real_estate' || /\brent|suburb|house|solwezi|manyama|kabitaka|mushitala|mukuba|saviye\b/.test(lower))) {
      const statsRes = await query<{
        suburb_area: string;
        district_name: string;
        cnt: string;
        min_ngwee: string;
        avg_ngwee: string;
        max_ngwee: string;
      }>(
        `SELECT p.suburb_area, d.name AS district_name,
                COUNT(*)::text AS cnt,
                MIN(p.price_ngwee)::text AS min_ngwee,
                ROUND(AVG(p.price_ngwee))::text AS avg_ngwee,
                MAX(p.price_ngwee)::text AS max_ngwee
         FROM properties p
         INNER JOIN districts d ON d.id = p.district_id
         WHERE p.status IN ('active', 'under_offer')
           AND p.transaction_type = 'for_rent'
           AND ($1::text IS NULL OR d.code = $1)
           AND ($2::text IS NULL OR p.suburb_area ILIKE '%' || $2 || '%')
         GROUP BY p.suburb_area, d.name
         ORDER BY AVG(p.price_ngwee) ASC
         LIMIT 6`,
        [intent.districtCode, intent.suburbHint]
      );

      if (statsRes.rows.length > 0) {
        const lines = statsRes.rows.map(
          (r) =>
            `${r.suburb_area} (${r.district_name}): avg K${Math.round(Number(r.avg_ngwee) / 100).toLocaleString('en-US')}/mo (K${Math.round(Number(r.min_ngwee) / 100).toLocaleString('en-US')}–K${Math.round(Number(r.max_ngwee) / 100).toLocaleString('en-US')}, ${r.cnt} listed)`
        );
        const topProps = await query<{
          slug: string;
          title: string;
          price_ngwee: string;
          price_period: string;
          suburb_area: string;
          image_urls: string[];
        }>(
          `SELECT p.slug, p.title, p.price_ngwee::text, p.price_period, p.suburb_area, p.image_urls
           FROM properties p INNER JOIN districts d ON d.id = p.district_id
           WHERE p.status IN ('active', 'under_offer') AND p.transaction_type = 'for_rent'
             AND ($1::text IS NULL OR d.code = $1)
             AND ($2::text IS NULL OR p.suburb_area ILIKE '%' || $2 || '%')
           ORDER BY p.price_ngwee ASC LIMIT 3`,
          [intent.districtCode, intent.suburbHint]
        );

        res.json({
          success: true,
          message: 'AI market analysis completed.',
          correlationId: req.correlationId,
          data: {
            reply: `Here is the live Potai rental breakdown${intent.suburbHint ? ` for ${intent.suburbHint}` : ''}: ${lines.join(' · ')}. High-cost executive suburbs include Kabitaka, Mukuba, Mushitala & Mbonge, while Saviye, Kyawama, Messengers & Manyama offer great medium-cost value.`,
            intentSummary: `Live Market Analysis · ${intent.summary}`,
            suggestions: topProps.rows.map((p) => ({
              title: p.title,
              href: `/real-estate/${p.slug}`,
              priceLabel: `K${Math.round(Number(p.price_ngwee) / 100).toLocaleString('en-US')}${p.price_period === 'per_month' ? '/mo' : ''}`,
              tag: 'Real Estate',
              subtitle: p.suburb_area,
              imageUrl: Array.isArray(p.image_urls) ? (p.image_urls[0] ?? null) : null,
            })),
            followUps: [
              'Show cheapest rentals in Solwezi',
              '3-bed house with borehole and solar',
              'Rentals in Manyama under K3500',
              'Open GIS Map & Analytics',
            ],
          },
        });
        return;
      }
    }

    // 6. Grounded Multi-Keyword Search with Scoring & Smart Relaxation
    const kwArray = intent.keywords;
    const kwRegex = kwArray.length > 0 ? kwArray.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') : null;

    const suggestions: RichSuggestion[] = [];
    let relaxedUsed = false;

    // 6a. Real Estate search
    if (intent.scope === 'real_estate' || intent.scope === 'all') {
      const orderSql =
        intent.sortMode === 'premium' ? 'p.price_ngwee DESC' : 'p.price_ngwee ASC';
      const runPropQuery = async (strict: boolean) =>
        query<{
          slug: string;
          title: string;
          price_ngwee: string;
          price_period: string;
          suburb_area: string;
          bedrooms: number | null;
          has_borehole: boolean;
          has_solar_backup: boolean;
          image_urls: string[];
          district_name: string;
        }>(
          `SELECT p.slug, p.title, p.price_ngwee::text, p.price_period, p.suburb_area,
                  p.bedrooms, p.has_borehole, p.has_solar_backup, p.image_urls, d.name AS district_name
           FROM properties p
           INNER JOIN districts d ON d.id = p.district_id
           WHERE p.status IN ('active', 'under_offer')
             AND ($1::text IS NULL OR d.code = $1)
             AND ($2::text IS NULL OR p.suburb_area ILIKE '%' || $2 || '%' OR p.title ILIKE '%' || $2 || '%')
             AND ($3::text IS NULL OR p.transaction_type = $3)
             AND ($4::bigint IS NULL OR p.price_ngwee <= $4)
             AND ($5::bigint IS NULL OR p.price_ngwee >= $5)
             AND ($6::int IS NULL OR p.bedrooms = $6 OR ($6 > 0 AND p.bedrooms >= $6))
             AND ($7::boolean = FALSE OR p.has_borehole = TRUE)
             AND ($8::boolean = FALSE OR p.has_solar_backup = TRUE)
             AND ($9::boolean = FALSE OR p.has_wall_fence = TRUE)
             AND ($10::text IS NULL OR p.title ~* $10 OR p.suburb_area ~* $10 OR p.description ~* $10 OR $2::text IS NOT NULL OR $6::int IS NOT NULL OR $3::text IS NOT NULL)
           ORDER BY ${orderSql}
           LIMIT 4`,
          [
            intent.districtCode,
            strict ? intent.suburbHint : null,
            intent.transactionType,
            strict ? intent.maxPriceNgwee : null,
            strict ? intent.minPriceNgwee : null,
            strict ? intent.bedrooms : null,
            strict ? intent.hasBorehole : false,
            strict ? intent.hasSolarBackup : false,
            strict ? intent.hasWallFence : false,
            strict ? kwRegex : null,
          ]
        );

      let pRes = await runPropQuery(true);
      if (pRes.rows.length === 0 && intent.scope === 'real_estate') {
        pRes = await runPropQuery(false);
        if (pRes.rows.length > 0) relaxedUsed = true;
      }

      for (const p of pRes.rows) {
        const perks = [
          p.bedrooms !== null ? (p.bedrooms === 0 ? 'Bedsitter' : `${p.bedrooms} Bed`) : null,
          p.has_borehole ? 'Borehole' : null,
          p.has_solar_backup ? 'Solar' : null,
        ]
          .filter(Boolean)
          .join(' · ');
        suggestions.push({
          title: p.title,
          href: `/real-estate/${p.slug}`,
          priceLabel: `K${Math.round(Number(p.price_ngwee) / 100).toLocaleString('en-US')}${p.price_period === 'per_month' ? '/mo' : ''}`,
          tag: 'Real Estate',
          subtitle: `${p.suburb_area}, ${p.district_name}${perks ? ` · ${perks}` : ''}`,
          imageUrl: Array.isArray(p.image_urls) ? (p.image_urls[0] ?? null) : null,
        });
      }
    }

    // 6b. Services & Trades search
    if (intent.scope === 'services' || intent.scope === 'all') {
      const sRes = await query<{
        slug: string;
        title: string;
        rate_ngwee: string;
        suburb_area: string;
        service_category: string;
        image_urls: string[];
        district_name: string;
      }>(
        `SELECT s.slug, s.title, s.rate_ngwee::text, s.suburb_area, s.service_category, s.image_urls, d.name AS district_name
         FROM service_listings s
         INNER JOIN districts d ON d.id = s.district_id
         WHERE s.status = 'active'
           AND ($1::text IS NULL OR d.code = $1)
           AND ($2::bigint IS NULL OR s.rate_ngwee <= $2)
           AND ($3::text IS NULL OR s.title ~* $3 OR s.description ~* $3 OR s.service_category ~* $3 OR s.suburb_area ~* $3)
         ORDER BY ${intent.sortMode === 'premium' ? 's.rate_ngwee DESC' : 's.rate_ngwee ASC'}
         LIMIT 4`,
        [intent.districtCode, intent.maxPriceNgwee, kwRegex]
      );
      for (const s of sRes.rows) {
        suggestions.push({
          title: s.title,
          href: `/services/${s.slug}`,
          priceLabel: `From K${Math.round(Number(s.rate_ngwee) / 100).toLocaleString('en-US')}`,
          tag: 'Service',
          subtitle: `${s.suburb_area}, ${s.district_name}`,
          imageUrl: Array.isArray(s.image_urls) ? (s.image_urls[0] ?? null) : null,
        });
      }
    }

    // 6c. Marketplace items search
    if (intent.scope === 'marketplace' || intent.scope === 'all') {
      const orderSql =
        intent.sortMode === 'cheapest'
          ? 'l.price_ngwee ASC'
          : intent.sortMode === 'premium'
            ? 'l.price_ngwee DESC'
            : 'l.published_at DESC NULLS LAST';

      const runListQuery = async (strict: boolean) =>
        query<{
          slug: string;
          title: string;
          price_ngwee: string;
          category_name: string;
          district_name: string;
          image_url: string | null;
        }>(
          `SELECT l.slug, l.title, l.price_ngwee::text, c.name AS category_name, d.name AS district_name,
                  (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS image_url
           FROM listings l
           INNER JOIN categories c ON c.id = l.category_id
           INNER JOIN districts d ON d.id = l.district_id
           WHERE l.status = 'active'
             AND ($1::text IS NULL OR d.code = $1)
             AND ($2::text IS NULL OR c.slug = $2)
             AND ($3::bigint IS NULL OR l.price_ngwee <= $3)
             AND ($4::bigint IS NULL OR l.price_ngwee >= $4)
             AND ($5::text IS NULL OR l.title ~* $5 OR l.description ~* $5 OR $2::text IS NOT NULL)
           ORDER BY ${orderSql}
           LIMIT 4`,
          [
            strict ? intent.districtCode : null,
            intent.categoryHint,
            strict ? intent.maxPriceNgwee : null,
            strict ? intent.minPriceNgwee : null,
            strict ? kwRegex : null,
          ]
        );

      let lRes = await runListQuery(true);
      if (lRes.rows.length === 0 && intent.categoryHint) {
        lRes = await runListQuery(false);
        if (lRes.rows.length > 0) relaxedUsed = true;
      }

      for (const l of lRes.rows) {
        suggestions.push({
          title: l.title,
          href: `/listings/${l.slug}`,
          priceLabel: `K${Math.round(Number(l.price_ngwee) / 100).toLocaleString('en-US')}`,
          tag: l.category_name,
          subtitle: l.district_name,
          imageUrl: l.image_url,
        });
      }
    }

    // 7. Craft intelligent, domain-aware reply + dynamic follow-up chips
    const topSuggestions = suggestions.slice(0, 5);
    const isLoadShedding = /\b(zesco|load shedding|blackout|power cut|backup power)\b/.test(lower);

    let reply = '';
    if (topSuggestions.length > 0) {
      if (isLoadShedding) {
        reply = `For ZESCO load shedding in North-Western Province, a 3kVA–5kVA hybrid inverter paired with a 48V LiFePO4 battery or portable power station keeps Wi-Fi, lights, TVs, and fridges running smoothly. Here are ${topSuggestions.length} live verified options in stock right now:`;
      } else if (relaxedUsed) {
        reply = `I didn't find an exact match for every filter (${intent.summary}), so I smartly broadened the criteria to show you the ${topSuggestions.length} closest live alternatives available right now:`;
      } else {
        reply = `Found ${topSuggestions.length} verified live ${topSuggestions.length === 1 ? 'match' : 'matches'} for "${intent.summary}". Tap any card to inspect photos & details, or refine your search with a follow-up (like "cheaper" or "in Manyama"):`;
      }
    } else {
      reply = `I searched our live Solwezi, Manyama & Kalumbila database (${intent.summary}) and didn't find a direct match yet. Try asking for a broader budget or district, or save a search under Saved Searches to get an instant real-time notification the moment one is listed!`;
    }

    const followUps: string[] = [];
    if (intent.scope === 'real_estate') {
      if (intent.sortMode !== 'cheapest') followUps.push('Show cheaper options');
      if (!intent.hasBorehole) followUps.push('Only with borehole & solar');
      followUps.push(intent.districtCode === 'MANYAMA' ? 'Check Solwezi instead' : 'Check Manyama instead');
      followUps.push('Average rent in Solwezi suburbs');
    } else if (intent.scope === 'services') {
      followUps.push('Show cheapest trades in Solwezi');
      followUps.push('Hire a cleaner or maid');
      followUps.push('How does BoZ escrow protect my booking?');
    } else {
      if (intent.sortMode !== 'cheapest') followUps.push('Show cheapest options');
      if (intent.categoryHint !== 'solar-energy') followUps.push('Solar backup for ZESCO load shedding');
      followUps.push('2-bed house in Mushitala under K6000');
      followUps.push('How does multi-seller checkout work?');
    }

    res.json({
      success: true,
      message: 'AI assistant replied.',
      correlationId: req.correlationId,
      data: {
        reply,
        intentSummary: intent.summary,
        suggestions: topSuggestions,
        followUps: followUps.slice(0, 4),
      },
    });
  } catch (err) {
    next(err);
  }
});
