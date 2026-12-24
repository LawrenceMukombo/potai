'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Building2,
  Compass,
  Layers,
  MapPin,
  ShieldCheck,
  Wrench,
} from 'lucide-react';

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

type BasemapId = 'carto_voyager' | 'carto_positron' | 'osm_standard';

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

function getTileConfig(basemap: BasemapId): { url: string; attribution: string } {
  const customUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim();
  const cartoKey = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();

  if (basemap === 'carto_voyager') {
    const base = customUrl || 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
    return {
      url: cartoKey && !base.includes('key=') ? `${base}?key=${encodeURIComponent(cartoKey)}` : base,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    };
  }
  if (basemap === 'carto_positron') {
    const base = 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
    return {
      url: cartoKey ? `${base}?key=${encodeURIComponent(cartoKey)}` : base,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    };
  }
  return {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function PotaiGisMap({ features, heightClass = 'h-[480px]' }: PotaiGisMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const markersLayerRef = useRef<import('leaflet').LayerGroup | null>(null);

  const hasCartoKey = Boolean(process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim());
  const [basemap, setBasemap] = useState<BasemapId>(hasCartoKey ? 'carto_voyager' : 'osm_standard');
  const [tileError, setTileError] = useState(false);
  const [activeLayers, setActiveLayers] = useState<Record<GisFeature['properties']['layer'], boolean>>({
    property_rent: true,
    property_sale: true,
    service: true,
    inspection_desk: true,
    district: true,
  });

  const visibleFeatures = useMemo(
    () => features.filter((f) => activeLayers[f.properties.layer]),
    [features, activeLayers]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [-12.173, 26.392],
        zoom: 12,
        scrollWheelZoom: true,
        zoomControl: true,
      });

      const cfg = getTileConfig(hasCartoKey ? 'carto_voyager' : 'osm_standard');
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: 19,
      });
      tl.on('tileerror', () => setTileError(true));
      tl.on('tileload', () => setTileError(false));
      tl.addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      tileLayerRef.current = tl;
      markersLayerRef.current = group;
    }

    void initMap();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  // Switch CARTO / OSM basemap dynamically
  useEffect(() => {
    async function swapTiles() {
      if (!mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (tileLayerRef.current) {
        tileLayerRef.current.remove();
      }
      setTileError(false);
      const cfg = getTileConfig(basemap);
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: 19,
      });
      tl.on('tileerror', () => setTileError(true));
      tl.on('tileload', () => setTileError(false));
      tl.addTo(mapRef.current);
      tileLayerRef.current = tl;
    }
    void swapTiles();
  }, [basemap]);

  // Render GeoJSON markers whenever features or layer filters change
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
          ? `<img src="${escapeHtml(props.imageUrl)}" alt="${escapeHtml(props.title)}" style="width:100%;height:96px;object-fit:cover;border-radius:10px;margin-bottom:8px;" />`
          : '';
        const priceHtml = props.priceLabel
          ? `<div style="font-weight:800;color:#198A00;font-size:13px;margin:4px 0;">${escapeHtml(props.priceLabel)}</div>`
          : '';
        const tierHtml = props.tier
          ? `<span style="display:inline-block;background:#F3F4F6;color:#374151;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;margin-left:6px;">${escapeHtml(props.tier)}</span>`
          : '';
        const linkHtml = props.href
          ? `<a href="${escapeHtml(props.href)}" style="display:inline-block;margin-top:6px;background:#198A00;color:#ffffff;font-size:11px;font-weight:700;padding:5px 12px;border-radius:999px;text-decoration:none;">View Details →</a>`
          : '';

        marker.bindPopup(
          `<div style="min-width:210px;max-width:250px;font-family:system-ui,sans-serif;">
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

  const toggleLayer = (layer: GisFeature['properties']['layer']) => {
    setActiveLayers((prev) => ({ ...prev, [layer]: !prev[layer] }));
  };

  return (
    <div className="rounded-3xl border border-surface-border bg-white overflow-hidden shadow-sm">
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
                Showing {visibleFeatures.length} geolocated features across Solwezi, Manyama &amp; Kalumbila (EPSG:4326)
              </p>
            </div>
          </div>

          {/* Basemap Switcher (CARTO / OSM) */}
          <div className="flex items-center gap-1.5 text-[11px]">
            <Layers className="h-3.5 w-3.5 text-ebay-muted" />
            {(
              [
                { id: 'carto_voyager', label: 'CARTO Voyager' },
                { id: 'carto_positron', label: 'CARTO Light' },
                { id: 'osm_standard', label: 'OpenStreetMap' },
              ] as const
            ).map((bm) => (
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
              Basemap tiles could not be loaded (network/provider issue). Switch to OpenStreetMap fallback or retry.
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
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />

      {/* Legend Footer */}
      <div className="px-4 py-2.5 bg-white border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-ebay-muted">
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5 text-[#198A00]" /> Click any pin for property, service, or desk details</span>
          <span className="hidden sm:inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[#DE2010]" /> PostGIS 3.4 Spatial Index</span>
          <span className="hidden md:inline-flex items-center gap-1"><Wrench className="h-3.5 w-3.5 text-[#2563EB]" /> CARTO / OSM Compliant</span>
        </span>
        <span>CRS: WGS84 (EPSG:4326)</span>
      </div>
    </div>
  );
}
