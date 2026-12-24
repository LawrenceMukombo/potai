'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import 'leaflet/dist/leaflet.css';
import {
  Bath,
  BedDouble,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Ruler,
  Scan,
  X,
} from 'lucide-react';
import { formatZmwClient } from '@/lib/api';
import {
  ALL_BASEMAP_OPTIONS,
  formatDistanceLabel,
  getPotaiBasemap,
  hasConfiguredCartoKey,
  haversineDistanceKm,
  type PotaiBasemapId,
} from '@/components/leafletBasemaps';

export interface MapPropertyItem {
  id: string;
  slug: string;
  title: string;
  transactionType: string;
  propertyType: string;
  priceNgwee: number;
  pricePeriod: string;
  suburbArea: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqm: number | null;
  areaHectares: number | null;
  hasBorehole: boolean;
  hasSolarBackup: boolean;
  hasWallFence: boolean;
  imageUrls: string[];
  latitude?: number | null;
  longitude?: number | null;
  gpsVerified?: boolean;
  districtName: string;
}

export interface SpatialFilterState {
  active: boolean;
  matchingIds: string[];
  distanceById: Record<string, number>;
  radiusKm: number;
  lat: number;
  lng: number;
}

interface RealEstateExplorerMapProps {
  properties: MapPropertyItem[];
  onSpatialFilterChange?: (filter: SpatialFilterState | null) => void;
  clearPinSignal?: number;
}

export function RealEstateExplorerMap({
  properties,
  onSpatialFilterChange,
  clearPinSignal = 0,
}: RealEstateExplorerMapProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const pinsLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const buyerLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const measureLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const shouldFlyToPinRef = useRef(false);

  const [basemap, setBasemap] = useState<PotaiBasemapId>(() =>
    hasConfiguredCartoKey() ? 'carto_voyager' : 'osm_standard'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number; zoom: number }>({
    lat: -12.1688,
    lng: 26.3894,
    zoom: 12,
  });

  const [buyerLocation, setBuyerLocation] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [pickingBuyerPin, setPickingBuyerPin] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(0);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [measuring, setMeasuring] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Array<[number, number]>>([]);

  const [selectedProperty, setSelectedProperty] = useState<MapPropertyItem | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [basemapNotice, setBasemapNotice] = useState<string | null>(null);

  // Respond to external Clear Pin button clicks from the property grid banner
  useEffect(() => {
    if (clearPinSignal > 0) {
      setBuyerLocation(null);
      setRadiusKm(0);
      setGeoMessage(null);
      setPickingBuyerPin(false);
    }
  }, [clearPinSignal]);

  const mappedProperties = useMemo(() => {
    return properties
      .filter((p) => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .map((p) => {
        const distKm = buyerLocation
          ? haversineDistanceKm(buyerLocation.lat, buyerLocation.lng, p.latitude!, p.longitude!)
          : null;
        return { property: p, distKm };
      })
      .filter((entry) => {
        if (!buyerLocation || radiusKm <= 0) return true;
        return entry.distKm !== null && entry.distKm <= radiusKm;
      })
      .sort((a, b) => {
        if (a.distKm !== null && b.distKm !== null) return a.distKm - b.distKm;
        return 0;
      });
  }, [properties, buyerLocation, radiusKm]);

  // Sync spatial radius filter live up to the Real Estate property cards grid
  useEffect(() => {
    if (!onSpatialFilterChange) return;
    if (!buyerLocation) {
      onSpatialFilterChange(null);
      return;
    }
    const matchingIds: string[] = [];
    const distanceById: Record<string, number> = {};
    for (const entry of mappedProperties) {
      matchingIds.push(entry.property.id);
      if (entry.distKm !== null) {
        distanceById[entry.property.id] = entry.distKm;
      }
    }
    onSpatialFilterChange({
      active: true,
      matchingIds,
      distanceById,
      radiusKm,
      lat: buyerLocation.lat,
      lng: buyerLocation.lng,
    });
  }, [buyerLocation, radiusKm, mappedProperties, onSpatialFilterChange]);

  // Close popup if selected property falls outside updated radius
  useEffect(() => {
    if (!selectedProperty) return;
    const stillVisible = mappedProperties.some((e) => e.property.id === selectedProperty.id);
    if (!stillVisible) {
      setSelectedProperty(null);
    }
  }, [mappedProperties, selectedProperty]);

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

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(() => mapRef.current?.invalidateSize(), 200);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Initialize Leaflet Map once
  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!mapElRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !mapElRef.current) return;

      const map = L.map(mapElRef.current, {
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
      }).addTo(map);
      if (cfg.id.startsWith('carto_')) {
        let errorCount = 0;
        tl.on('tileerror', () => {
          errorCount += 1;
          if (errorCount === 4) {
            setBasemapNotice('CARTO basemap tiles could not load — switched to OpenStreetMap fallback.');
            setBasemap('osm_standard');
          }
        });
      }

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

      tileLayerRef.current = tl;
      pinsLayerRef.current = L.layerGroup().addTo(map);
      buyerLayerRef.current = L.layerGroup().addTo(map);
      measureLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    void init();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        pinsLayerRef.current = null;
        buyerLayerRef.current = null;
        measureLayerRef.current = null;
      }
    };
  }, []);

  // Switch basemap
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
            setBasemapNotice('CARTO basemap tiles could not load — switched to OpenStreetMap fallback.');
            setBasemap('osm_standard');
          }
        });
      } else if (cfg.id !== 'osm_standard') {
        setBasemapNotice(null);
      }
      tileLayerRef.current = tl;
    }
    void swap();
  }, [basemap]);

  // Handle click events (Buyer pin drop OR distance ruler)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const onClick = (ev: import('leaflet').LeafletMouseEvent) => {
      const lat = Number(ev.latlng.lat.toFixed(6));
      const lng = Number(ev.latlng.lng.toFixed(6));
      if (measuring) {
        setMeasurePoints((prev) => [...prev, [lat, lng]]);
        return;
      }
      if (pickingBuyerPin) {
        shouldFlyToPinRef.current = true;
        setBuyerLocation({ lat, lng, label: `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
        setPickingBuyerPin(false);
        setGeoMessage(
          `GIS pin dropped at ${lat.toFixed(4)}, ${lng.toFixed(4)}. Drag the blue pin or adjust the radius slider to filter properties live.`
        );
        if (radiusKm === 0) setRadiusKm(15);
      }
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [pickingBuyerPin, measuring, radiusKm]);

  // Draw distance ruler
  useEffect(() => {
    async function drawMeasure() {
      if (!measureLayerRef.current) return;
      const L = (await import('leaflet')).default;
      const group = measureLayerRef.current;
      group.clearLayers();
      if (measurePoints.length === 0) return;

      for (const pt of measurePoints) {
        L.circleMarker(pt, { radius: 5, fillColor: '#198A00', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(group);
      }
      if (measurePoints.length >= 2) {
        L.polyline(measurePoints, { color: '#198A00', weight: 3, dashArray: '6 6' }).addTo(group);
      }
    }
    void drawMeasure();
  }, [measurePoints]);

  // Draw draggable buyer GIS pin & interactive radius circle
  useEffect(() => {
    async function renderBuyerPin() {
      if (!buyerLayerRef.current || !mapRef.current) return;
      const L = (await import('leaflet')).default;
      const group = buyerLayerRef.current;
      group.clearLayers();
      if (!buyerLocation) return;

      let radiusCircle: import('leaflet').Circle | null = null;
      if (radiusKm > 0) {
        radiusCircle = L.circle([buyerLocation.lat, buyerLocation.lng], {
          radius: radiusKm * 1000,
          color: '#2563EB',
          weight: 2,
          dashArray: '6 4',
          fillColor: '#2563EB',
          fillOpacity: 0.09,
        }).addTo(group);
      }

      const pinIcon = L.divIcon({
        className: 'potai-draggable-buyer-pin',
        html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.28);"></span>
          <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#2563EB;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);cursor:grab;"></span>
        </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([buyerLocation.lat, buyerLocation.lng], {
        draggable: true,
        icon: pinIcon,
        zIndexOffset: 1000,
      })
        .bindTooltip('Your GIS Pin — drag anywhere to filter properties', { direction: 'top', offset: [0, -10] })
        .addTo(group);

      marker.on('drag', () => {
        const pos = marker.getLatLng();
        if (radiusCircle) {
          radiusCircle.setLatLng(pos);
        }
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const lat = Number(pos.lat.toFixed(6));
        const lng = Number(pos.lng.toFixed(6));
        shouldFlyToPinRef.current = false;
        setBuyerLocation({ lat, lng, label: `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
        setGeoMessage(
          `GIS pin moved to ${lat.toFixed(4)}, ${lng.toFixed(4)} — showing properties within ${radiusKm > 0 ? `${radiusKm} km` : 'any distance'}.`
        );
      });

      if (shouldFlyToPinRef.current) {
        shouldFlyToPinRef.current = false;
        if (radiusCircle) {
          mapRef.current.fitBounds(radiusCircle.getBounds(), { padding: [32, 32], maxZoom: 14 });
        } else {
          mapRef.current.flyTo([buyerLocation.lat, buyerLocation.lng], 12, { duration: 0.7 });
        }
      }
    }
    void renderBuyerPin();
  }, [buyerLocation, radiusKm]);

  // Render property pins
  useEffect(() => {
    async function renderPins() {
      if (!pinsLayerRef.current || !mapRef.current) return;
      const L = (await import('leaflet')).default;
      const group = pinsLayerRef.current;
      group.clearLayers();

      for (const { property, distKm } of mappedProperties) {
        const isRent = property.transactionType === 'for_rent';
        const isSelected = selectedProperty?.id === property.id;
        const marker = L.circleMarker([property.latitude!, property.longitude!], {
          radius: isSelected ? 12 : 9,
          fillColor: isRent ? '#198A00' : '#EF7D00',
          color: isSelected ? '#111111' : '#ffffff',
          weight: isSelected ? 3.5 : 2.5,
          fillOpacity: 0.95,
        });

        const priceText = `${formatZmwClient(property.priceNgwee)}${property.pricePeriod === 'per_month' ? '/mo' : ''}`;
        marker.bindTooltip(
          `${property.title} · ${priceText}${distKm !== null ? ` (${distKm.toFixed(1)} km)` : ''}`,
          { direction: 'top' }
        );

        marker.on('click', () => {
          setSelectedProperty(property);
          setActivePhotoIdx(0);
        });

        marker.addTo(group);
      }
    }
    void renderPins();
  }, [mappedProperties, selectedProperty]);

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Device GPS is not supported in this browser. Click "Drop My Pin on Map" instead.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        shouldFlyToPinRef.current = true;
        setBuyerLocation({ lat, lng, label: `My Device GPS (±${Math.round(pos.coords.accuracy)}m)` });
        if (radiusKm === 0) setRadiusKm(15);
        setLocating(false);
        setGeoMessage(
          `Showing properties nearest to your GPS location (${lat.toFixed(4)}, ${lng.toFixed(4)}). Drag the blue pin or slide the radius to adjust.`
        );
      },
      (err) => {
        setLocating(false);
        setGeoMessage(err.message || 'Location permission denied. Click "Drop My Pin on Map" to choose manually.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleFitAll = async () => {
    if (!mapRef.current || mappedProperties.length === 0) return;
    const L = (await import('leaflet')).default;
    const bounds = L.latLngBounds(
      mappedProperties.map((e) => [e.property.latitude!, e.property.longitude!] as [number, number])
    );
    mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  };

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const selectedPhotos = selectedProperty?.imageUrls?.length ? selectedProperty.imageUrls : [];
  const selectedDistKm =
    selectedProperty && buyerLocation && selectedProperty.latitude && selectedProperty.longitude
      ? haversineDistanceKm(buyerLocation.lat, buyerLocation.lng, selectedProperty.latitude, selectedProperty.longitude)
      : null;

  return (
    <section
      ref={wrapperRef}
      className={`rounded-3xl border border-surface-border bg-white overflow-hidden shadow-sm flex flex-col ${
        isFullscreen ? 'h-screen w-screen rounded-none' : ''
      }`}
    >
      {/* Buyer GIS Location, Basemap & Pro Controls Toolbar */}
      <div className="p-4 border-b border-surface-border bg-ebay-panel/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] text-white flex items-center justify-center">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">
                Interactive Property GIS Map ({mappedProperties.length} properties)
              </h2>
              <p className="text-[11px] text-ebay-muted">
                Switch to Satellite to inspect roofs &amp; roads, set your GIS pin, measure distance, or click any pin for photos.
              </p>
            </div>
          </div>

          {/* 4 Basemaps */}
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

        {/* Action Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseMyGps}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {locating ? 'Locating...' : 'Use My GPS'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMeasuring(false);
                setPickingBuyerPin((v) => !v);
                setGeoMessage(
                  !pickingBuyerPin ? 'Click anywhere on the map below to drop your GIS reference pin.' : null
                );
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                pickingBuyerPin
                  ? 'bg-ebay-ink text-white border-ebay-ink'
                  : 'bg-white border-surface-border text-ebay-ink hover:bg-slate-50'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
              {pickingBuyerPin ? 'Tap Map Now...' : 'Drop My Pin'}
            </button>

            <button
              type="button"
              onClick={() => {
                setPickingBuyerPin(false);
                setMeasuring((m) => !m);
                if (measuring) setMeasurePoints([]);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                measuring
                  ? 'bg-[#198A00] text-white border-[#198A00]'
                  : 'bg-white border-surface-border text-ebay-ink hover:bg-slate-50'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              {measuring ? 'Measuring...' : 'Ruler'}
            </button>

            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={() => setMeasurePoints([])}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-3 py-1.5 text-xs font-extrabold"
              >
                <span>{formatDistanceLabel(totalMeasuredKm)}</span>
                <X className="h-3 w-3" />
              </button>
            )}

            {buyerLocation && (
              <button
                type="button"
                onClick={() => {
                  setBuyerLocation(null);
                  setRadiusKm(0);
                  setGeoMessage(null);
                }}
                className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                Clear Pin
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { label: 'Solwezi', center: [-12.166, 26.402] as [number, number], zoom: 13 },
              { label: 'Manyama', center: [-12.3118, 25.8546] as [number, number], zoom: 14 },
              { label: 'Kalumbila', center: [-12.2737, 25.3805] as [number, number], zoom: 13 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => mapRef.current?.flyTo(b.center, b.zoom, { duration: 0.8 })}
                className="rounded-full bg-white border border-surface-border hover:border-[#198A00] px-2.5 py-1 font-semibold text-ebay-ink"
              >
                {b.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void handleFitAll()}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border hover:bg-slate-50 px-2.5 py-1 font-bold text-ebay-ink"
            >
              <Scan className="h-3 w-3 text-[#198A00]" />
              Fit All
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

        {/* Interactive Live Radius Slider & Quick Presets when Buyer Pin is Active */}
        {buyerLocation && (
          <div className="rounded-2xl bg-blue-50/90 border border-blue-200 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-blue-950">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                <span>
                  {radiusKm > 0
                    ? `Radius Filter: Within ${radiusKm} km (${mappedProperties.length} matching)`
                    : `Pin Active: All Distances (${mappedProperties.length} sorted nearest first)`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[2, 5, 10, 15, 25, 50, 0].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => {
                      shouldFlyToPinRef.current = true;
                      setRadiusKm(km);
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                      radiusKm === km
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'bg-white text-blue-900 border border-blue-200 hover:bg-blue-100'
                    }`}
                  >
                    {km === 0 ? 'Any' : `${km} km`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] font-bold text-blue-900 w-10">1 km</span>
              <input
                type="range"
                min={1}
                max={100}
                step={1}
                aria-label="Interactive radius slider in kilometres"
                value={radiusKm > 0 ? Math.min(radiusKm, 100) : 15}
                onChange={(e) => {
                  shouldFlyToPinRef.current = false;
                  setRadiusKm(Number(e.target.value));
                }}
                className="flex-1 accent-[#2563EB] cursor-pointer h-2 rounded-lg"
              />
              <span className="text-[11px] font-bold text-blue-900 w-14 text-right">100 km</span>
            </div>
            <p className="text-[11px] text-blue-800">
              Tip: <strong>Drag the blue pin</strong> anywhere on the map or slide the radius bar — both the map and the
              property list below update instantly.
            </p>
          </div>
        )}

        {basemapNotice && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900">
            {basemapNotice}
          </div>
        )}

        {geoMessage && !buyerLocation && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900">
            {geoMessage}
          </div>
        )}
      </div>

      {/* Interactive Map + Rich Multi-Photo Property Popup Card */}
      <div className={`relative ${isFullscreen ? 'flex-1' : ''}`}>
        <div
          ref={mapElRef}
          className={`w-full z-0 ${isFullscreen ? 'h-full' : 'h-[460px]'} ${
            pickingBuyerPin || measuring ? 'cursor-crosshair' : ''
          }`}
        />

        {selectedProperty && (
          <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-[370px] z-[500] rounded-3xl bg-white border border-surface-border shadow-2xl overflow-hidden">
            {/* Multi-Photo Gallery Carousel inside Popup */}
            <div className="relative h-48 bg-slate-100">
              {selectedPhotos.length > 0 ? (
                <img
                  src={selectedPhotos[activePhotoIdx] ?? selectedPhotos[0]}
                  alt={selectedProperty.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-ebay-muted">
                  No photo available
                </div>
              )}

              <button
                type="button"
                aria-label="Close property preview"
                onClick={() => setSelectedProperty(null)}
                className="absolute top-2.5 right-2.5 h-8 w-8 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>

              <span
                className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white ${
                  selectedProperty.transactionType === 'for_rent' ? 'bg-[#198A00]' : 'bg-[#EF7D00]'
                }`}
              >
                {selectedProperty.transactionType === 'for_rent' ? 'For Rent' : 'For Sale'}
              </span>

              {selectedPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setActivePhotoIdx((i) => (i - 1 + selectedPhotos.length) % selectedPhotos.length)
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setActivePhotoIdx((i) => (i + 1) % selectedPhotos.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute bottom-2 right-2.5 rounded-full bg-black/70 text-white text-[10px] font-bold px-2 py-0.5">
                    {activePhotoIdx + 1} / {selectedPhotos.length} photos
                  </span>
                </>
              )}
            </div>

            {selectedPhotos.length > 1 && (
              <div className="flex gap-1.5 px-3 pt-2 overflow-x-auto bg-white">
                {selectedPhotos.map((u, idx) => (
                  <button
                    key={`${u}-${idx}`}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`h-10 w-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                      idx === activePhotoIdx ? 'border-[#198A00]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={u} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="p-4 space-y-2.5">
              <div>
                <p className="text-lg font-black text-[#198A00]">
                  {formatZmwClient(selectedProperty.priceNgwee)}
                  {selectedProperty.pricePeriod === 'per_month' && (
                    <span className="text-xs font-semibold text-ebay-muted ml-1">/ month</span>
                  )}
                </p>
                <h3 className="text-sm font-extrabold text-ebay-ink leading-snug line-clamp-2">
                  {selectedProperty.title}
                </h3>
                <p className="text-[11px] text-ebay-muted flex flex-wrap items-center gap-1.5 mt-0.5">
                  <MapPin className="h-3 w-3 text-[#198A00]" />
                  <span>
                    {selectedProperty.suburbArea}, {selectedProperty.districtName}
                  </span>
                  {selectedDistKm !== null && (
                    <span className="rounded-full bg-blue-100 text-blue-800 px-2 py-0.5 text-[10px] font-bold">
                      {formatDistanceLabel(selectedDistKm)} away
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-ebay-ink">
                {selectedProperty.bedrooms !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ebay-panel px-2.5 py-0.5 font-semibold">
                    <BedDouble className="h-3 w-3" /> {selectedProperty.bedrooms} Bed
                  </span>
                )}
                {selectedProperty.bathrooms !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ebay-panel px-2.5 py-0.5 font-semibold">
                    <Bath className="h-3 w-3" /> {selectedProperty.bathrooms} Bath
                  </span>
                )}
                {selectedProperty.gpsVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 font-bold text-[10px]">
                    <CheckCircle2 className="h-3 w-3" /> Verified GPS
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link
                  href={`/real-estate/${selectedProperty.slug}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white text-xs font-bold py-2.5 px-4"
                >
                  Open Full Details &amp; Photos
                </Link>
                {selectedProperty.latitude && selectedProperty.longitude && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selectedProperty.latitude},${selectedProperty.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Get Google Maps Directions"
                    className="inline-flex items-center justify-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel text-ebay-ink text-xs font-bold py-2.5 px-3"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#198A00]" />
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Coordinates & Legend Status Bar */}
      <div className="px-4 py-2 bg-white border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-ebay-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-semibold text-ebay-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-[#198A00]" /> For Rent
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-ebay-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF7D00]" /> For Sale / Land
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-ebay-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Your GIS Pin
          </span>
        </div>
        <span className="font-mono text-[11px] text-ebay-ink">
          Lat: {cursorCoords.lat.toFixed(5)} · Lng: {cursorCoords.lng.toFixed(5)} · Zoom: {cursorCoords.zoom}
        </span>
      </div>
    </section>
  );
}
