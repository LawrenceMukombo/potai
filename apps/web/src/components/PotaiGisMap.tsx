'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Building2,
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Ruler,
  Scan,
  Search,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ALL_BASEMAP_OPTIONS,
  formatDistanceLabel,
  getPotaiBasemap,
  hasConfiguredCartoKey,
  haversineDistanceKm,
  type PotaiBasemapId,
} from '@/components/leafletBasemaps';

export interface GisFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    layer: 'district' | 'inspection_desk' | 'property_rent' | 'property_sale' | 'service';
    id: string;
    title: string;
    subtitle: string;
    priceLabel?: string;
    tier?: string;
    districtCode?: string;
    imageUrl?: string | null;
    href?: string;
    operatingHours?: string;
  };
}

interface PotaiGisMapProps {
  features: GisFeature[];
  heightClass?: string;
}

const LAYER_META: Record<
  GisFeature['properties']['layer'],
  { label: string; color: string; short: string }
> = {
  property_rent: { label: 'Rentals', color: '#198A00', short: 'Rent' },
  property_sale: { label: 'For Sale / Land', color: '#EF7D00', short: 'Sale' },
  service: { label: 'Services & Trades', color: '#2563EB', short: 'Trade' },
  inspection_desk: { label: 'Inspection Desks', color: '#DE2010', short: 'Desk' },
  district: { label: 'District Hubs', color: '#111827', short: 'Hub' },
};

const QUICK_VIEWS: Array<{ label: string; center: [number, number]; zoom: number }> = [
  { label: 'Solwezi Suburbs', center: [-12.166, 26.402], zoom: 13 },
  { label: 'Manyama', center: [-12.3118, 25.8546], zoom: 14 },
  { label: 'Kalumbila', center: [-12.2737, 25.3805], zoom: 13 },
  { label: 'All NW Province', center: [-12.23, 25.92], zoom: 9 },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function PotaiGisMap({ features, heightClass = 'h-[480px]' }: PotaiGisMapProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const markersLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const measureLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const gpsLayerRef = useRef<import('leaflet').LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<PotaiBasemapId>(() =>
    hasConfiguredCartoKey() ? 'carto_voyager' : 'osm_standard'
  );
  const [tileError, setTileError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number; zoom: number }>({
    lat: -12.1688,
    lng: 26.3894,
    zoom: 12,
  });

  // Search inside map
  const [searchQuery, setSearchQuery] = useState('');
  const [locating, setLocating] = useState(false);

  // Interactive Distance Ruler
  const [measuring, setMeasuring] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Array<[number, number]>>([]);

  const [activeLayers, setActiveLayers] = useState<Record<GisFeature['properties']['layer'], boolean>>({
    property_rent: true,
    property_sale: true,
    service: true,
    inspection_desk: true,
    district: true,
  });

  const visibleFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return features.filter((f) => {
      if (!activeLayers[f.properties.layer]) return false;
      if (!q) return true;
      return (
        f.properties.title.toLowerCase().includes(q) ||
        f.properties.subtitle.toLowerCase().includes(q)
      );
    });
  }, [features, activeLayers, searchQuery]);

  const totalMeasuredKm = useMemo(() => {
    if (measurePoints.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < measurePoints.length; i++) {
      sum += haversineDistanceKm(
        measurePoints[i - 1]![0],
        measurePoints[i - 1]![1],
        measurePoints[i]![0],
        measurePoints[i]![1]
      );
    }
    return sum;
  }, [measurePoints]);

  // Listen to browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      setTimeout(() => mapRef.current?.invalidateSize(), 200);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [-12.1688, 26.395],
        zoom: 12,
        scrollWheelZoom: true,
        zoomControl: true,
      });

      L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

      const cfg = getPotaiBasemap(hasConfiguredCartoKey() ? 'carto_voyager' : 'osm_standard');
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        maxNativeZoom: cfg.maxNativeZoom,
      });
      tl.on('tileerror', () => setTileError(true));
      tl.on('tileload', () => setTileError(false));
      tl.addTo(map);

      map.on('mousemove', (e: import('leaflet').LeafletMouseEvent) => {
        setCursorCoords({
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
          zoom: map.getZoom(),
        });
      });
      map.on('zoomend', () => {
        const c = map.getCenter();
        setCursorCoords({
          lat: Number(c.lat.toFixed(5)),
          lng: Number(c.lng.toFixed(5)),
          zoom: map.getZoom(),
        });
      });

      markersLayerRef.current = L.layerGroup().addTo(map);
      measureLayerRef.current = L.layerGroup().addTo(map);
      gpsLayerRef.current = L.layerGroup().addTo(map);
      tileLayerRef.current = tl;
      mapRef.current = map;
    }

    void initMap();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
        measureLayerRef.current = null;
        gpsLayerRef.current = null;
      }
    };
  }, []);

  // Switch basemap dynamically
  useEffect(() => {
    async function swapTiles() {
      if (!mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (tileLayerRef.current) tileLayerRef.current.remove();
      setTileError(false);
      const cfg = getPotaiBasemap(basemap);
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        maxNativeZoom: cfg.maxNativeZoom,
      });
      tl.on('tileerror', () => setTileError(true));
      tl.on('tileload', () => setTileError(false));
      tl.addTo(mapRef.current);
      tileLayerRef.current = tl;
    }
    void swapTiles();
  }, [basemap]);

  // Handle distance measurement clicks
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onClick = (ev: import('leaflet').LeafletMouseEvent) => {
      if (!measuring) return;
      setMeasurePoints((prev) => [...prev, [Number(ev.latlng.lat.toFixed(6)), Number(ev.latlng.lng.toFixed(6))]]);
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [measuring]);

  // Draw measurement polyline & vertices
  useEffect(() => {
    async function drawMeasure() {
      if (!measureLayerRef.current) return;
      const L = (await import('leaflet')).default;
      const group = measureLayerRef.current;
      group.clearLayers();
      if (measurePoints.length === 0) return;

      for (const [idx, pt] of measurePoints.entries()) {
        L.circleMarker(pt, {
          radius: 5,
          fillColor: '#198A00',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 1,
        })
          .bindTooltip(idx === 0 ? 'Start' : `Point ${idx + 1}`, { direction: 'top' })
          .addTo(group);
      }

      if (measurePoints.length >= 2) {
        L.polyline(measurePoints, {
          color: '#198A00',
          weight: 3,
          dashArray: '6 6',
        }).addTo(group);
      }
    }
    void drawMeasure();
  }, [measurePoints]);

  // Render GeoJSON markers
  useEffect(() => {
    async function renderPins() {
      if (!markersLayerRef.current || !mapRef.current) return;
      const L = (await import('leaflet')).default;
      const group = markersLayerRef.current;
      group.clearLayers();

      for (const feat of visibleFeatures) {
        const [lng, lat] = feat.geometry.coordinates;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const props = feat.properties;
        const meta = LAYER_META[props.layer];

        const marker = L.circleMarker([lat, lng], {
          radius: props.layer === 'district' ? 11 : props.layer === 'inspection_desk' ? 10 : 8,
          fillColor: meta.color,
          color: '#ffffff',
          weight: 2.5,
          opacity: 1,
          fillOpacity: 0.92,
        });

        const imgHtml = props.imageUrl
          ? `<img src="${escapeHtml(props.imageUrl)}" alt="${escapeHtml(props.title)}" style="width:100%;height:105px;object-fit:cover;border-radius:10px;margin-bottom:8px;" />`
          : '';
        const priceHtml = props.priceLabel
          ? `<div style="font-weight:800;color:#198A00;font-size:13px;margin:4px 0;">${escapeHtml(props.priceLabel)}</div>`
          : '';
        const tierHtml = props.tier
          ? `<span style="display:inline-block;background:#F3F4F6;color:#374151;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;margin-left:6px;">${escapeHtml(props.tier)}</span>`
          : '';
        const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
        const linkHtml = props.href
          ? `<div style="display:flex;gap:6px;margin-top:8px;">
               <a href="${escapeHtml(props.href)}" style="flex:1;text-align:center;background:#198A00;color:#ffffff;font-size:11px;font-weight:700;padding:6px 10px;border-radius:999px;text-decoration:none;">View Details →</a>
               <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="background:#F3F4F6;color:#111827;font-size:11px;font-weight:700;padding:6px 10px;border-radius:999px;text-decoration:none;">Directions</a>
             </div>`
          : '';

        marker.bindPopup(
          `<div style="min-width:220px;max-width:260px;font-family:system-ui,sans-serif;">
            ${imgHtml}
            <div style="margin-bottom:4px;">
              <span style="display:inline-block;background:${meta.color};color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;">${escapeHtml(meta.label)}</span>
              ${tierHtml}
            </div>
            <div style="font-weight:800;font-size:13px;color:#111827;line-height:1.3;">${escapeHtml(props.title)}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px;">${escapeHtml(props.subtitle)}</div>
            ${priceHtml}
            ${linkHtml}
          </div>`
        );

        marker.addTo(group);
      }
    }

    void renderPins();
  }, [visibleFeatures]);

  const flyTo = (center: [number, number], zoom: number) => {
    mapRef.current?.flyTo(center, zoom, { duration: 0.9 });
  };

  const handleFitAll = async () => {
    if (!mapRef.current || visibleFeatures.length === 0) return;
    const L = (await import('leaflet')).default;
    const latlngs = visibleFeatures.map((f) => [f.geometry.coordinates[1], f.geometry.coordinates[0]] as [number, number]);
    const bounds = L.latLngBounds(latlngs);
    mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const L = (await import('leaflet')).default;
        const { latitude, longitude, accuracy } = pos.coords;
        if (gpsLayerRef.current && mapRef.current) {
          gpsLayerRef.current.clearLayers();
          L.circle([latitude, longitude], {
            radius: Math.min(accuracy, 500),
            color: '#2563EB',
            weight: 1.5,
            fillColor: '#2563EB',
            fillOpacity: 0.12,
          }).addTo(gpsLayerRef.current);
          L.circleMarker([latitude, longitude], {
            radius: 8,
            fillColor: '#2563EB',
            color: '#ffffff',
            weight: 3,
            fillOpacity: 1,
          })
            .bindTooltip(`Your GPS (±${Math.round(accuracy)}m)`, { direction: 'top' })
            .addTo(gpsLayerRef.current);
          mapRef.current.flyTo([latitude, longitude], 14, { duration: 0.9 });
        }
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const toggleLayer = (layer: GisFeature['properties']['layer']) => {
    setActiveLayers((prev) => ({ ...prev, [layer]: !prev[layer] }));
  };

  return (
    <div
      ref={wrapperRef}
      className={`rounded-3xl border border-surface-border bg-white overflow-hidden shadow-sm flex flex-col ${
        isFullscreen ? 'h-screen w-screen rounded-none' : ''
      }`}
    >
      {/* Map Controls Toolbar */}
      <div className="p-4 border-b border-surface-border space-y-3 bg-ebay-panel/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] text-white flex items-center justify-center">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">
                Potai Live PostGIS Spatial Map — North-Western Province
              </h2>
              <p className="text-[11px] text-ebay-muted">
                Showing {visibleFeatures.length} geolocated features · Streets, Satellite, Distance Ruler &amp; Live GPS
              </p>
            </div>
          </div>

          {/* Basemap Switcher (CARTO Streets, Satellite, CARTO Light, OSM) */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <Layers className="h-3.5 w-3.5 text-ebay-muted" />
            {ALL_BASEMAP_OPTIONS.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => setBasemap(bm.id)}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  basemap === bm.id
                    ? 'bg-[#198A00] text-white'
                    : 'bg-white border border-surface-border text-ebay-ink hover:bg-ebay-panel'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Enterprise Map Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-3.5 w-3.5 text-ebay-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search suburb, house, service (e.g. Kabitaka, Manyama)..."
              className="w-full rounded-full border border-surface-border bg-white pl-8 pr-8 py-1.5 text-xs text-ebay-ink focus:outline-none focus:border-[#198A00]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear map search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-ebay-muted hover:text-ebay-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              disabled={locating}
              onClick={handleLocateMe}
              className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-3 py-1.5 font-bold disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {locating ? 'Locating...' : 'My GPS'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMeasuring((m) => !m);
                if (measuring) setMeasurePoints([]);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-bold border transition ${
                measuring
                  ? 'bg-[#198A00] text-white border-[#198A00]'
                  : 'bg-white border-surface-border text-ebay-ink hover:bg-slate-50'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              {measuring ? 'Measuring (Click Map)' : 'Measure Distance'}
            </button>

            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={() => setMeasurePoints([])}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-3 py-1.5 font-extrabold"
              >
                <span>{formatDistanceLabel(totalMeasuredKm)}</span>
                <X className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleFitAll()}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:bg-slate-50 px-3 py-1.5 font-bold text-ebay-ink"
            >
              <Scan className="h-3.5 w-3.5 text-[#198A00]" />
              Fit All
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:bg-slate-50 px-3 py-1.5 font-bold text-ebay-ink"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </button>
          </div>
        </div>

        {/* Layer Toggles + Quick-Fly Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(LAYER_META) as Array<GisFeature['properties']['layer']>).map((layerKey) => {
              const meta = LAYER_META[layerKey];
              const count = features.filter((f) => f.properties.layer === layerKey).length;
              const active = activeLayers[layerKey];
              return (
                <button
                  key={layerKey}
                  type="button"
                  onClick={() => toggleLayer(layerKey)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                    active
                      ? 'bg-white border-ebay-ink/30 text-ebay-ink shadow-xs'
                      : 'bg-slate-100 border-transparent text-slate-400 line-through'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: active ? meta.color : '#CBD5E1' }}
                  />
                  <span>{meta.label}</span>
                  <span className="text-[10px] opacity-70">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_VIEWS.map((qv) => (
              <button
                key={qv.label}
                type="button"
                onClick={() => flyTo(qv.center, qv.zoom)}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:border-[#198A00] px-2.5 py-1 text-[11px] font-semibold text-ebay-ink"
              >
                <MapPin className="h-3 w-3 text-[#198A00]" />
                {qv.label}
              </button>
            ))}
          </div>
        </div>

        {tileError && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              Basemap tiles failed to load. Switch to OpenStreetMap or Satellite fallback.
            </span>
            <button
              type="button"
              onClick={() => setBasemap('osm_standard')}
              className="rounded-full bg-amber-600 text-white px-3 py-1 text-[11px] font-bold shrink-0"
            >
              Use OSM Fallback
            </button>
          </div>
        )}
      </div>

      {/* Leaflet Canvas */}
      <div
        ref={containerRef}
        className={`w-full z-0 ${isFullscreen ? 'flex-1' : heightClass} ${measuring ? 'cursor-crosshair' : ''}`}
      />

      {/* Live Coordinates & Legend Status Bar */}
      <div className="px-4 py-2 bg-white border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-ebay-muted">
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5 text-[#198A00]" /> Click any pin for details &amp; directions</span>
          <span className="hidden sm:inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[#DE2010]" /> PostGIS 3.4</span>
          <span className="hidden md:inline-flex items-center gap-1"><Wrench className="h-3.5 w-3.5 text-[#2563EB]" /> CARTO · Satellite · OSM</span>
        </span>
        <span className="font-mono text-[11px] text-ebay-ink">
          Lat: {cursorCoords.lat.toFixed(5)} · Lng: {cursorCoords.lng.toFixed(5)} · Zoom: {cursorCoords.zoom}
        </span>
      </div>
    </div>
  );
}
