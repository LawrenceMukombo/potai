import { Router } from 'express';
import { query } from '../db.js';

export const analyticsRouter = Router();

// Verified Solwezi, Manyama & Kalumbila suburb GPS coordinates (WGS84 / EPSG:4326)
const SUBURB_COORDS: Array<{ match: RegExp; lat: number; lng: number; tier: string }> = [
  { match: /mukuba/i, lat: -12.1385, lng: 26.3925, tier: 'High-Cost' },
  { match: /kabitaka/i, lat: -12.166, lng: 26.442, tier: 'High-Cost' },
  { match: /mbonge/i, lat: -12.1265, lng: 26.428, tier: 'High-Cost' },
  { match: /mushitala/i, lat: -12.1543, lng: 26.4232, tier: 'High-Cost' },
  { match: /kimbale/i, lat: -12.1642, lng: 26.3845, tier: 'High-Cost' },
  { match: /town|cbd/i, lat: -12.1688, lng: 26.3894, tier: 'High-Cost' },
  { match: /saviye/i, lat: -12.1805, lng: 26.406, tier: 'Medium-Cost' },
  { match: /kandundu/i, lat: -12.1502, lng: 26.3904, tier: 'Medium-Cost' },
  { match: /magrade/i, lat: -12.1732, lng: 26.4007, tier: 'Medium-Cost' },
  { match: /weighbridge/i, lat: -12.1875, lng: 26.422, tier: 'Medium-Cost' },
  { match: /college/i, lat: -12.1824, lng: 26.4004, tier: 'Medium-Cost' },
  { match: /urban/i, lat: -12.1705, lng: 26.386, tier: 'Medium-Cost' },
  { match: /kyawama/i, lat: -12.1764, lng: 26.3836, tier: 'Suburb' },
  { match: /messengers/i, lat: -12.1628, lng: 26.3915, tier: 'Suburb' },
  { match: /manyama/i, lat: -12.3118, lng: 25.8546, tier: 'Medium-Cost' },
  { match: /kalumbila/i, lat: -12.2737, lng: 25.3805, tier: 'High-Cost' },
];

function resolveSuburbCoord(suburb: string, fallbackLat: number, fallbackLng: number, index: number) {
  const hit = SUBURB_COORDS.find((s) => s.match.test(suburb));
  // Tiny deterministic jitter so pins in the same suburb never overlap completely
  const angle = (index * 137.5 * Math.PI) / 180;
  const r = 0.0022 * ((index % 4) + 1);
  const baseLat = hit ? hit.lat : fallbackLat;
  const baseLng = hit ? hit.lng : fallbackLng;
  return {
    lat: Number((baseLat + Math.sin(angle) * r).toFixed(6)),
    lng: Number((baseLng + Math.cos(angle) * r).toFixed(6)),
    tier: hit ? hit.tier : 'Medium-Cost',
  };
}

/**
 * GET /api/v1/analytics/overview
 * Public live marketplace, real estate, services, orders, escrow & tester quality analytics.
 */
analyticsRouter.get('/overview', async (_req, res, next) => {
  try {
    const [
      kpiRes,
      catRes,
      distRes,
      formatRes,
      paymentRes,
      suburbRes,
      trendRes,
      feedbackRes,
    ] = await Promise.all([
      query<{
        active_listings: string;
        total_properties: string;
        total_services: string;
        total_orders: string;
        total_gmv_ngwee: string;
        active_escrow_ngwee: string;
        verified_users: string;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM listings WHERE status = 'active')::text AS active_listings,
          (SELECT COUNT(*) FROM properties WHERE status = 'active')::text AS total_properties,
          (SELECT COUNT(*) FROM service_listings WHERE status = 'active')::text AS total_services,
          (SELECT COUNT(*) FROM orders WHERE status <> 'cancelled')::text AS total_orders,
          COALESCE((SELECT SUM(total_ngwee) FROM orders WHERE status <> 'cancelled'), 0)::text AS total_gmv_ngwee,
          COALESCE((SELECT SUM(total_ngwee) FROM orders WHERE payment_status = 'protected_held'), 0)::text AS active_escrow_ngwee,
          (SELECT COUNT(*) FROM users WHERE verification_status = 'verified_active')::text AS verified_users
      `),

      query<{
        slug: string;
        name: string;
        item_count: string;
        total_value_ngwee: string;
        avg_price_ngwee: string;
      }>(`
        SELECT c.slug, c.name,
               COUNT(l.id)::text AS item_count,
               COALESCE(SUM(l.price_ngwee), 0)::text AS total_value_ngwee,
               COALESCE(ROUND(AVG(l.price_ngwee)), 0)::text AS avg_price_ngwee
        FROM categories c
        INNER JOIN listings l ON l.category_id = c.id AND l.status = 'active'
        WHERE c.is_active = TRUE
        GROUP BY c.id, c.slug, c.name
        HAVING COUNT(l.id) > 0
        ORDER BY SUM(l.price_ngwee) DESC, c.name ASC
      `),

      query<{
        code: string;
        name: string;
        listings_count: string;
        properties_count: string;
        services_count: string;
        orders_count: string;
      }>(`
        SELECT d.code, d.name,
               (SELECT COUNT(*) FROM listings l WHERE l.district_id = d.id AND l.status = 'active')::text AS listings_count,
               (SELECT COUNT(*) FROM properties p WHERE p.district_id = d.id AND p.status = 'active')::text AS properties_count,
               (SELECT COUNT(*) FROM service_listings s WHERE s.district_id = d.id AND s.status = 'active')::text AS services_count,
               (SELECT COUNT(*) FROM orders o WHERE o.district_id = d.id AND o.status <> 'cancelled')::text AS orders_count
        FROM districts d
        WHERE d.is_active = TRUE
        ORDER BY d.name ASC
      `),

      query<{ listing_type: string; count: string }>(`
        SELECT listing_type, COUNT(*)::text AS count
        FROM listings
        WHERE status = 'active'
        GROUP BY listing_type
        ORDER BY COUNT(*) DESC
      `),

      query<{ payment_status: string; count: string; total_ngwee: string }>(`
        SELECT payment_status, COUNT(*)::text AS count, COALESCE(SUM(total_ngwee), 0)::text AS total_ngwee
        FROM orders
        GROUP BY payment_status
        ORDER BY COUNT(*) DESC
      `),

      query<{
        suburb_area: string;
        property_count: string;
        avg_rent_ngwee: string;
        min_rent_ngwee: string;
        max_rent_ngwee: string;
      }>(`
        SELECT suburb_area,
               COUNT(*)::text AS property_count,
               ROUND(AVG(price_ngwee))::text AS avg_rent_ngwee,
               MIN(price_ngwee)::text AS min_rent_ngwee,
               MAX(price_ngwee)::text AS max_rent_ngwee
        FROM properties
        WHERE status = 'active' AND transaction_type = 'for_rent'
        GROUP BY suburb_area
        ORDER BY AVG(price_ngwee) DESC
        LIMIT 14
      `),

      query<{ month_label: string; orders_count: string; gmv_ngwee: string }>(`
        SELECT TO_CHAR(DATE_TRUNC('month', placed_at), 'Mon YYYY') AS month_label,
               COUNT(*)::text AS orders_count,
               COALESCE(SUM(total_ngwee), 0)::text AS gmv_ngwee
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY DATE_TRUNC('month', placed_at)
        ORDER BY DATE_TRUNC('month', placed_at) ASC
        LIMIT 12
      `),

      query<{
        total_count: string;
        avg_overall: string | null;
        avg_ease: string | null;
        avg_speed: string | null;
        avg_design: string | null;
        avg_nps: string | null;
      }>(`
        SELECT COUNT(*)::text AS total_count,
               ROUND(AVG(overall_rating)::numeric, 2)::text AS avg_overall,
               ROUND(AVG(ease_of_use_rating)::numeric, 2)::text AS avg_ease,
               ROUND(AVG(speed_rating)::numeric, 2)::text AS avg_speed,
               ROUND(AVG(design_rating)::numeric, 2)::text AS avg_design,
               ROUND(AVG(nps_score)::numeric, 1)::text AS avg_nps
        FROM tester_feedback
        WHERE status = 'active'
      `).catch(() => ({
        rows: [{ total_count: '0', avg_overall: '0', avg_ease: '0', avg_speed: '0', avg_design: '0', avg_nps: '0' }],
      })),
    ]);

    const k = kpiRes.rows[0]!;
    const f = feedbackRes.rows[0]!;

    const formatLabels: Record<string, string> = {
      fixed_price: 'Direct Sale (Buy Now)',
      offer_enabled: 'Make an Offer',
      auction_bid: 'Timed Auction',
      inquiry_only: 'Inquiry Only',
    };

    const paymentLabels: Record<string, string> = {
      protected_held: 'BoZ Protected Escrow',
      released: 'Escrow Released',
      paid_at_collection: 'Paid at Desk',
      pending_direct_settlement: 'Pay on Collection',
      refunded: 'Refunded',
    };

    res.json({
      success: true,
      message: 'Live marketplace & GIS analytics retrieved.',
      data: {
        kpis: {
          activeListings: Number(k.active_listings),
          totalProperties: Number(k.total_properties),
          totalServices: Number(k.total_services),
          totalOrders: Number(k.total_orders),
          totalGmvZmw: Math.round(Number(k.total_gmv_ngwee) / 100),
          activeEscrowZmw: Math.round(Number(k.active_escrow_ngwee) / 100),
          verifiedUsers: Number(k.verified_users),
          feedbackCount: Number(f.total_count ?? 0),
          avgFeedbackRating: Number(f.avg_overall ?? 0),
          avgNps: Number(f.avg_nps ?? 0),
        },
        byCategory: catRes.rows.map((r) => ({
          slug: r.slug,
          name: r.name,
          itemCount: Number(r.item_count),
          totalValueZmw: Math.round(Number(r.total_value_ngwee) / 100),
          avgPriceZmw: Math.round(Number(r.avg_price_ngwee) / 100),
        })),
        byDistrict: distRes.rows.map((r) => ({
          code: r.code,
          name: r.name,
          listings: Number(r.listings_count),
          properties: Number(r.properties_count),
          services: Number(r.services_count),
          orders: Number(r.orders_count),
        })),
        sellingFormats: formatRes.rows.map((r) => ({
          key: r.listing_type,
          name: formatLabels[r.listing_type] ?? r.listing_type,
          value: Number(r.count),
        })),
        paymentBreakdown: paymentRes.rows.map((r) => ({
          key: r.payment_status,
          name: paymentLabels[r.payment_status] ?? r.payment_status,
          orders: Number(r.count),
          volumeZmw: Math.round(Number(r.total_ngwee) / 100),
        })),
        propertyRentBySuburb: suburbRes.rows.map((r) => {
          const hit = SUBURB_COORDS.find((s) => s.match.test(r.suburb_area));
          return {
            suburb: r.suburb_area.replace(/,?\s*Solwezi.*$/i, '').replace(/\(.*?\)/g, '').trim() || r.suburb_area,
            fullSuburb: r.suburb_area,
            count: Number(r.property_count),
            avgRentZmw: Math.round(Number(r.avg_rent_ngwee) / 100),
            minRentZmw: Math.round(Number(r.min_rent_ngwee) / 100),
            maxRentZmw: Math.round(Number(r.max_rent_ngwee) / 100),
            tier: hit?.tier ?? 'Medium-Cost',
          };
        }),
        monthlyOrdersTrend: trendRes.rows.map((r) => ({
          month: r.month_label,
          orders: Number(r.orders_count),
          gmvZmw: Math.round(Number(r.gmv_ngwee) / 100),
        })),
        feedbackMetrics: [
          { metric: 'Overall', score: Number(f.avg_overall ?? 0) },
          { metric: 'Ease of Use', score: Number(f.avg_ease ?? 0) },
          { metric: 'App Speed', score: Number(f.avg_speed ?? 0) },
          { metric: 'Design & Photos', score: Number(f.avg_design ?? 0) },
        ],
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/analytics/gis/geojson
 * PostGIS-powered RFC 7946 GeoJSON FeatureCollection for Potai GIS Map:
 * District centroids, SecureTrade Inspection Desks, Real Estate properties, and Services.
 */
analyticsRouter.get('/gis/geojson', async (_req, res, next) => {
  try {
    const [districtsRes, desksRes, propsRes, servicesRes] = await Promise.all([
      query<{
        id: string;
        code: string;
        name: string;
        lat: number | null;
        lng: number | null;
        listings_count: string;
        properties_count: string;
        services_count: string;
      }>(`
        SELECT d.id, d.code, d.name,
               ST_Y(d.centroid) AS lat,
               ST_X(d.centroid) AS lng,
               (SELECT COUNT(*) FROM listings l WHERE l.district_id = d.id AND l.status = 'active')::text AS listings_count,
               (SELECT COUNT(*) FROM properties p WHERE p.district_id = d.id AND p.status = 'active')::text AS properties_count,
               (SELECT COUNT(*) FROM service_listings s WHERE s.district_id = d.id AND s.status = 'active')::text AS services_count
        FROM districts d
        WHERE d.is_active = TRUE
      `),

      query<{
        id: string;
        code: string;
        name: string;
        address_summary: string;
        operating_hours: string | null;
        district_name: string;
        lat: number | null;
        lng: number | null;
      }>(`
        SELECT pp.id, pp.code, pp.name, pp.address_summary, pp.operating_hours,
               d.name AS district_name,
               COALESCE(ST_Y(pp.location), ST_Y(d.centroid)) AS lat,
               COALESCE(ST_X(pp.location), ST_X(d.centroid)) AS lng
        FROM pickup_points pp
        INNER JOIN districts d ON d.id = pp.district_id
        WHERE pp.is_active = TRUE OR pp.is_proposed_pilot = TRUE
      `),

      query<{
        id: string;
        slug: string;
        title: string;
        suburb_area: string;
        transaction_type: string;
        property_type: string;
        price_ngwee: string;
        price_period: string;
        bedrooms: number | null;
        image_urls: string[] | null;
        latitude: number | null;
        longitude: number | null;
        gps_verified: boolean;
        district_code: string;
        district_name: string;
        d_lat: number | null;
        d_lng: number | null;
      }>(`
        SELECT p.id, p.slug, p.title, p.suburb_area, p.transaction_type, p.property_type,
               p.price_ngwee::text, p.price_period, p.bedrooms, p.image_urls,
               p.latitude, p.longitude, p.gps_verified,
               d.code AS district_code, d.name AS district_name,
               ST_Y(d.centroid) AS d_lat, ST_X(d.centroid) AS d_lng
        FROM properties p
        INNER JOIN districts d ON d.id = p.district_id
        WHERE p.status = 'active'
        ORDER BY p.created_at DESC
        LIMIT 100
      `),

      query<{
        id: string;
        slug: string;
        title: string;
        service_category: string;
        pricing_model: string;
        suburb_area: string;
        rate_ngwee: string;
        image_urls: string[] | null;
        district_code: string;
        district_name: string;
        d_lat: number | null;
        d_lng: number | null;
      }>(`
        SELECT s.id, s.slug, s.title, s.service_category, s.pricing_model, s.suburb_area,
               s.rate_ngwee::text, s.image_urls,
               d.code AS district_code, d.name AS district_name,
               ST_Y(d.centroid) AS d_lat, ST_X(d.centroid) AS d_lng
        FROM service_listings s
        INNER JOIN districts d ON d.id = s.district_id
        WHERE s.status = 'active'
        ORDER BY s.created_at DESC
        LIMIT 60
      `),
    ]);

    const features: Array<{
      type: 'Feature';
      geometry: { type: 'Point'; coordinates: [number, number] };
      properties: Record<string, unknown>;
    }> = [];

    for (const d of districtsRes.rows) {
      const lat = d.lat ?? -12.1688;
      const lng = d.lng ?? 26.3894;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          layer: 'district',
          id: d.id,
          code: d.code,
          title: `${d.name} District Hub`,
          subtitle: `${d.listings_count} items · ${d.properties_count} properties · ${d.services_count} services`,
          districtCode: d.code,
          listingsCount: Number(d.listings_count),
          propertiesCount: Number(d.properties_count),
          servicesCount: Number(d.services_count),
          href: `/browse?district=${d.code}`,
        },
      });
    }

    for (const pp of desksRes.rows) {
      const lat = pp.lat ?? -12.1688;
      const lng = pp.lng ?? 26.3894;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          layer: 'inspection_desk',
          id: pp.id,
          title: pp.name,
          subtitle: pp.address_summary,
          operatingHours: pp.operating_hours ?? 'Mon–Sat 08:00–17:00 CAT',
          districtName: pp.district_name,
          href: '/trust',
        },
      });
    }

    propsRes.rows.forEach((p, idx) => {
      const fallback = resolveSuburbCoord(
        p.suburb_area || p.district_name,
        p.d_lat ?? -12.1688,
        p.d_lng ?? 26.3894,
        idx
      );
      const lat = typeof p.latitude === 'number' && Number.isFinite(p.latitude) ? p.latitude : fallback.lat;
      const lng = typeof p.longitude === 'number' && Number.isFinite(p.longitude) ? p.longitude : fallback.lng;
      const priceZmw = Math.round(Number(p.price_ngwee) / 100);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          layer: p.transaction_type === 'for_rent' ? 'property_rent' : 'property_sale',
          id: p.id,
          slug: p.slug,
          title: p.title,
          subtitle: `${p.suburb_area}, ${p.district_name}`,
          priceZmw,
          priceLabel:
            p.price_period === 'per_month'
              ? `K${priceZmw.toLocaleString('en-ZM')}/mo`
              : `K${priceZmw.toLocaleString('en-ZM')}`,
          propertyType: p.property_type,
          bedrooms: p.bedrooms,
          tier: fallback.tier,
          gpsVerified: Boolean(p.gps_verified),
          districtCode: p.district_code,
          imageUrl: Array.isArray(p.image_urls) ? (p.image_urls[0] ?? null) : null,
          href: `/real-estate/${p.slug}`,
        },
      });
    });

    servicesRes.rows.forEach((s, idx) => {
      const coord = resolveSuburbCoord(
        s.suburb_area || s.district_name,
        s.d_lat ?? -12.1688,
        s.d_lng ?? 26.3894,
        idx + 30
      );
      const rateZmw = Math.round(Number(s.rate_ngwee) / 100);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [coord.lng, coord.lat] },
        properties: {
          layer: 'service',
          id: s.id,
          slug: s.slug,
          title: s.title,
          subtitle: `${s.service_category.replace(/_/g, ' ')} · ${s.suburb_area}, ${s.district_name}`,
          priceZmw: rateZmw,
          priceLabel: `K${rateZmw.toLocaleString('en-ZM')} (${s.pricing_model.replace(/_/g, ' ')})`,
          districtCode: s.district_code,
          imageUrl: Array.isArray(s.image_urls) ? (s.image_urls[0] ?? null) : null,
          href: `/services/${s.slug}`,
        },
      });
    });

    res.json({
      success: true,
      message: 'PostGIS GeoJSON spatial feed retrieved.',
      data: {
        type: 'FeatureCollection',
        crs: 'EPSG:4326',
        totalFeatures: features.length,
        features,
      },
    });
  } catch (err) {
    next(err);
  }
});
