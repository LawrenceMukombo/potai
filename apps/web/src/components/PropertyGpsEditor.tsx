'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Layers,
  Link2,
  MapPin,
  Maximize2,
  Minimize2,
  Save,
  Scan,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  ALL_BASEMAP_OPTIONS,
  getPotaiBasemap,
  hasConfiguredCartoKey,
  type PotaiBasemapId,
} from '@/components/leafletBasemaps';

interface PropertyGpsEditorProps {
  propertyId: string;
  title: string;
  suburbArea: string;
  initialLat: number | null;
  initialLng: number | null;
  gpsVerified: boolean;
  gpsSource?: string;
  canEdit: boolean;
  onUpdated?: (next: { latitude: number; longitude: number; gpsVerified: boolean; gpsSource: string }) => void;
}

const SUBURB_PRESETS = [
  { label: 'Solwezi CBD / Town', lat: -12.1688, lng: 26.3894 },
  { label: 'Kabitaka Hills (Solwezi)', lat: -12.166, lng: 26.442 },
  { label: 'Mushitala (Solwezi)', lat: -12.1543, lng: 26.4232 },
  { label: 'Mukuba (Solwezi)', lat: -12.1385, lng: 26.3925 },
  { label: 'Mbonge (Solwezi)', lat: -12.1265, lng: 26.428 },
  { label: 'Kandundu (Solwezi)', lat: -12.1502, lng: 26.3904 },
  { label: 'Kimbale / Urban (Solwezi)', lat: -12.1642, lng: 26.3845 },
  { label: 'Messengers (Solwezi)', lat: -12.1628, lng: 26.3915 },
  { label: 'Magrade (Solwezi)', lat: -12.1732, lng: 26.4007 },
  { label: 'Kyawama (Solwezi)', lat: -12.1764, lng: 26.3836 },
  { label: 'Saviye (Solwezi)', lat: -12.1805, lng: 26.406 },
  { label: 'Solwezi College of Education', lat: -12.1824, lng: 26.4004 },
  { label: 'Weighbridge (Solwezi T5)', lat: -12.1875, lng: 26.422 },
  { label: 'Manyama Township', lat: -12.3118, lng: 25.8546 },
  { label: 'Kalumbila Town Estate', lat: -12.2737, lng: 25.3805 },
];

function parseGoogleMapsOrCoords(raw: string): { lat: number; lng: number } | null {
  const s = raw.trim();
  if (!s) return null;
  const m = s.match(/(-?\d{1,2}\.\d+)\s*[,/\s]\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -18.2 || lat > -8.1 || lng < 21.8 || lng > 33.9) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function PropertyGpsEditor({
  propertyId,
  title,
  suburbArea,
  initialLat,
  initialLng,
  gpsVerified,
  gpsSource,
  canEdit,
  onUpdated,
}: PropertyGpsEditorProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const markerRef = useRef<import('leaflet').CircleMarker | null>(null);

  const [basemap, setBasemap] = useState<PotaiBasemapId>(() =>
    hasConfiguredCartoKey() ? 'carto_voyager' : 'osm_standard'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lat, setLat] = useState<number>(initialLat ?? -12.1688);
  const [lng, setLng] = useState<number>(initialLng ?? 26.3894);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number; zoom: number }>({
    lat: initialLat ?? -12.1688,
    lng: initialLng ?? 26.3894,
    zoom: 15,
  });
  const [verified, setVerified] = useState<boolean>(gpsVerified);
  const [source, setSource] = useState<string>(gpsSource ?? 'suburb_researched');
  const [editOpen, setEditOpen] = useState<boolean>(false);
  const [pasteInput, setPasteInput] = useState<string>('');
  const [locating, setLocating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (typeof initialLat === 'number' && Number.isFinite(initialLat)) setLat(initialLat);
    if (typeof initialLng === 'number' && Number.isFinite(initialLng)) setLng(initialLng);
    setVerified(gpsVerified);
  }, [initialLat, initialLng, gpsVerified]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(() => mapRef.current?.invalidateSize(), 200);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Initialize Leaflet mini-map
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!mapElRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      const map = L.map(mapElRef.current, {
        center: [lat, lng],
        zoom: 15,
        scrollWheelZoom: true,
        zoomControl: true,
      });

      L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

      const cfg = getPotaiBasemap(hasConfiguredCartoKey() ? 'carto_voyager' : 'osm_standard');
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        maxNativeZoom: cfg.maxNativeZoom,
      }).addTo(map);
      if (cfg.id.startsWith('carto_')) {
        let errorCount = 0;
        tl.on('tileerror', () => {
          errorCount += 1;
          if (errorCount === 4) {
            setBasemap('osm_standard');
          }
        });
      }
      tileLayerRef.current = tl;

      const pin = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: '#198A00',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 0.95,
      })
        .bindTooltip(title, { direction: 'top' })
        .addTo(map);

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

      map.on('click', (ev: import('leaflet').LeafletMouseEvent) => {
        if (!canEdit) return;
        const nextLat = Number(ev.latlng.lat.toFixed(6));
        const nextLng = Number(ev.latlng.lng.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setSource('map_pin');
        setEditOpen(true);
        setStatusMsg({ type: 'ok', text: `Pin moved to ${nextLat}, ${nextLng}. Click "Save Verified GPS" to confirm.` });
      });

      mapRef.current = map;
      markerRef.current = pin;
    }

    void init();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit]);

  // Switch basemap (CARTO Streets, Satellite, CARTO Light, OSM)
  useEffect(() => {
    async function swap() {
      if (!mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (tileLayerRef.current) tileLayerRef.current.remove();
      const cfg = getPotaiBasemap(basemap);
      const tl = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: cfg.maxZoom,
        maxNativeZoom: cfg.maxNativeZoom,
      }).addTo(mapRef.current);
      if (cfg.id.startsWith('carto_')) {
        let errorCount = 0;
        tl.on('tileerror', () => {
          errorCount += 1;
          if (errorCount === 4) {
            setBasemap('osm_standard');
          }
        });
      }
      tileLayerRef.current = tl;
    }
    void swap();
  }, [basemap]);

  // Sync pin position
  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.panTo([lat, lng], { animate: true });
    }
  }, [lat, lng]);

  const handleUseDeviceGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: 'Device GPS is not supported by this browser.' });
      return;
    }
    setLocating(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        setSource('device_gps');
        setLocating(false);
        setStatusMsg({
          type: 'ok',
          text: `Captured device GPS (${nextLat}, ${nextLng}, accuracy ±${Math.round(pos.coords.accuracy)}m). Click Save to apply.`,
        });
      },
      (err) => {
        setLocating(false);
        setStatusMsg({ type: 'err', text: err.message || 'Unable to read device GPS. Allow location access.' });
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleParseGoogleMaps = () => {
    const parsed = parseGoogleMapsOrCoords(pasteInput);
    if (!parsed) {
      setStatusMsg({
        type: 'err',
        text: 'Could not find valid Zambian coordinates. Paste a Google Maps URL or "lat, lng" (e.g. -12.1660, 26.4420).',
      });
      return;
    }
    setLat(parsed.lat);
    setLng(parsed.lng);
    setSource('google_maps_link');
    setStatusMsg({ type: 'ok', text: `Parsed coordinates: ${parsed.lat}, ${parsed.lng}. Click Save to apply.` });
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{
        latitude: number;
        longitude: number;
        gpsVerified: boolean;
        gpsSource: string;
      }>(`/properties/${propertyId}/location`, {
        method: 'PATCH',
        body: JSON.stringify({ latitude: lat, longitude: lng, gpsSource: source }),
      });
      setVerified(res.data.gpsVerified);
      setSource(res.data.gpsSource);
      setStatusMsg({ type: 'ok', text: res.message });
      onUpdated?.(res.data);
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save GPS coordinates.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCoords = async () => {
    await navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <section
      ref={wrapperRef}
      className={`rounded-3xl border border-surface-border bg-white overflow-hidden flex flex-col ${
        isFullscreen ? 'h-screen w-screen rounded-none' : ''
      }`}
    >
      <div className="p-4 sm:p-5 border-b border-surface-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#198A00]" />
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">
                Property GPS Location — {suburbArea}
              </h2>
              <p className="text-[11px] text-ebay-muted font-mono">
                {lat.toFixed(6)}, {lng.toFixed(6)}{' '}
                {verified ? (
                  <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-sans font-bold">
                    <CheckCircle2 className="h-3 w-3" /> Owner / Admin Verified
                  </span>
                ) : (
                  <span className="ml-1.5 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-sans font-semibold">
                    Approximate Suburb Pin
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyCoords()}
              className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-3 py-1.5 text-xs font-bold text-ebay-ink"
            >
              <Copy className="h-3.5 w-3.5 text-ebay-muted" />
              {copied ? 'Copied!' : 'Copy GPS'}
            </button>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-3 py-1.5 text-xs font-bold text-ebay-ink"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#198A00]" />
              Google Maps
            </a>
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-[#198A00] hover:bg-[#147000] text-white px-3.5 py-1.5 text-xs font-bold"
              >
                <Compass className="h-3.5 w-3.5" />
                {editOpen ? 'Hide GPS Editor' : 'Correct GPS Pin'}
              </button>
            )}
          </div>
        </div>

        {/* Basemap + Recenter + Fullscreen Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-ebay-muted" />
            {ALL_BASEMAP_OPTIONS.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => setBasemap(bm.id)}
                className={`rounded-full px-2.5 py-1 font-bold transition ${
                  basemap === bm.id
                    ? 'bg-[#198A00] text-white'
                    : 'bg-ebay-panel border border-surface-border text-ebay-ink hover:bg-slate-100'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => mapRef.current?.flyTo([lat, lng], 16, { duration: 0.7 })}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:bg-slate-50 px-2.5 py-1 font-bold text-ebay-ink"
            >
              <Scan className="h-3 w-3 text-[#198A00]" />
              Recenter
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:bg-slate-50 px-2.5 py-1 font-bold text-ebay-ink"
            >
              {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Map */}
      <div
        ref={mapElRef}
        className={`w-full z-0 ${isFullscreen ? 'flex-1' : 'h-72 sm:h-80'}`}
        aria-label={`Map for ${title}`}
      />

      {/* Live Coordinates Strip */}
      <div className="px-4 py-1.5 bg-white border-t border-surface-border flex items-center justify-between text-[11px] text-ebay-muted">
        <span>Switch to <strong>Satellite</strong> to inspect roof &amp; plot boundaries</span>
        <span className="font-mono text-ebay-ink">
          Lat: {cursorCoords.lat.toFixed(5)} · Lng: {cursorCoords.lng.toFixed(5)} · Zoom: {cursorCoords.zoom}
        </span>
      </div>

      {canEdit && editOpen && (
        <div className="p-4 sm:p-5 bg-ebay-panel/60 border-t border-surface-border space-y-4">
          <p className="text-xs font-bold text-ebay-ink">
            Correct Property GPS Coordinates (Seller &amp; Admin Tools) — Choose any of the 4 options:
          </p>

          {statusMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white border border-surface-border px-3 py-1.5 text-[11px] font-semibold text-ebay-ink">
              1. Click anywhere on the map above (try Satellite!) to drop pin
            </span>
            <button
              type="button"
              disabled={locating}
              onClick={handleUseDeviceGps}
              className="inline-flex items-center gap-1.5 rounded-full bg-ebay-ink hover:bg-black text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {locating ? 'Reading GPS...' : '2. Use My Device GPS'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex-1 min-w-[220px] flex items-center rounded-xl border border-surface-border bg-white px-3">
              <Link2 className="h-4 w-4 text-ebay-muted shrink-0 mr-2" />
              <input
                type="text"
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="3. Paste Google Maps URL or -12.1660, 26.4420"
                className="w-full py-2 text-xs text-ebay-ink focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleParseGoogleMaps}
              className="rounded-xl border border-surface-border bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-ebay-ink"
            >
              Apply Link / Coords
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-ebay-ink">4a. Quick Suburb Preset</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const chosen = SUBURB_PRESETS.find((p) => p.label === e.target.value);
                  if (chosen) {
                    setLat(chosen.lat);
                    setLng(chosen.lng);
                    setSource('suburb_preset');
                  }
                }}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs text-ebay-ink"
              >
                <option value="">Select verified suburb...</option>
                {SUBURB_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold text-ebay-ink">4b. Latitude (South is negative)</span>
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => {
                  setLat(Number(e.target.value));
                  setSource('manual_entry');
                }}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-mono text-ebay-ink"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-ebay-ink">4c. Longitude (East is positive)</span>
              <input
                type="number"
                step="0.000001"
                value={lng}
                onChange={(e) => {
                  setLng(Number(e.target.value));
                  setSource('manual_entry');
                }}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-mono text-ebay-ink"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-xs px-6 py-2.5 shadow-sm disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving Verified GPS...' : 'Save Verified GPS Location'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
