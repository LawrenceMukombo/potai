-- 0017: Accurate Researched PostGIS GPS Coordinates for Properties & Districts
-- Additive, idempotent migration (NO WIPE, NO OVERWRITE of user-verified coordinates)

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location geometry(Point, 4326),
  ADD COLUMN IF NOT EXISTS gps_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS gps_source TEXT DEFAULT 'suburb_researched';

CREATE INDEX IF NOT EXISTS idx_properties_location ON properties USING GIST (location);

-- Update district centroids to researched real-world coordinates (WGS84 / EPSG:4326)
UPDATE districts SET centroid = ST_SetSRID(ST_MakePoint(26.3894, -12.1688), 4326), updated_at = NOW() WHERE code = 'SOLWEZI';
UPDATE districts SET centroid = ST_SetSRID(ST_MakePoint(25.8546, -12.3118), 4326), updated_at = NOW() WHERE code = 'MANYAMA';
UPDATE districts SET centroid = ST_SetSRID(ST_MakePoint(25.3805, -12.2737), 4326), updated_at = NOW() WHERE code = 'KALUMBILA';

-- Populate accurate researched coordinates for all 24 seeded Solwezi, Manyama & Kalumbila properties
-- (Only updates rows where gps_verified = FALSE so owner/admin manual corrections are always preserved)
UPDATE properties SET latitude = v.lat, longitude = v.lng, location = ST_SetSRID(ST_MakePoint(v.lng, v.lat), 4326), gps_source = 'suburb_researched', updated_at = NOW()
FROM (VALUES
  ('executive-town-cbd-bedsitter-solwezi',                  -12.1688, 26.3894),
  ('commercial-retail-office-plaza-solwezi-cbd',            -12.1674, 26.3882),
  ('executive-4bed-family-house-kimbale-solwezi',           -12.1642, 26.3845),
  ('1bed-modern-flat-urban-solwezi',                        -12.1705, 26.3860),
  ('1bed-cottage-messengers-solwezi',                       -12.1628, 26.3915),
  ('2bed-modern-semi-detached-kandundu-solwezi',            -12.1502, 26.3904),
  ('4bed-high-cost-house-mukuba-solwezi',                   -12.1385, 26.3925),
  ('3bed-standalone-house-mbonge-solwezi',                  -12.1265, 26.4280),
  ('2bed-master-self-contained-flat-mushitala-solwezi',     -12.1543, 26.4232),
  ('4bed-spacious-family-house-mushitala-solwezi',          -12.1525, 26.4258),
  ('titled-residential-plot-40x30-mushitala-solwezi',       -12.1560, 26.4215),
  ('3bed-family-house-kabitaka-solwezi',                    -12.1660, 26.4420),
  ('4bed-furnished-corporate-house-kabitaka-hills-solwezi', -12.1638, 26.4452),
  ('3bed-modern-house-magrade-solwezi',                     -12.1732, 26.4007),
  ('4bed-family-house-saviye-solwezi',                      -12.1805, 26.4060),
  ('modern-bedsitter-college-area-solwezi',                 -12.1824, 26.4004),
  ('2bed-house-weighbridge-solwezi',                        -12.1875, 26.4220),
  ('affordable-self-contained-bedsitter-kyawama-solwezi',   -12.1764, 26.3836),
  ('1bed-flat-manyama-township',                            -12.3118, 25.8546),
  ('2bed-modern-flat-manyama-new-site',                     -12.3092, 25.8580),
  ('3bed-family-house-manyama-bypass-lumwana-road',         -12.3145, 25.8505),
  ('neat-bedsitter-manyama-market-corridor',                -12.3128, 25.8562),
  ('5-hectare-titled-farm-smallholding-manyama',            -12.3210, 25.8440),
  ('furnished-2bed-executive-apartment-kalumbila',          -12.2737, 25.3805)
) AS v(slug, lat, lng)
WHERE properties.slug = v.slug AND properties.gps_verified = FALSE;
