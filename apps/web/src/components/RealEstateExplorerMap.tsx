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
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { formatZmwClient } from '@/lib/api';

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

interface RealEstateExplorerMapProps {
  properties: MapPropertyItem[];
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function RealEstateExplorerMap({ properties }: RealEstateExplorerMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const pinsLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const buyerLayerRef = useRef<import('leaflet').LayerGroup | null>(null);

  const [buyerLocation, setBuyerLocation] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [pickingBuyerPin, setPickingBuyerPin] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(0); // 0 = Any distance
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [selectedProperty, setSelectedProperty] = useState<MapPropertyItem | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const mappedProperties = useMemo(() => {
    return properties
      .filter((p) => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .map((p) => {
        const distKm = buyerLocation
          ? haversineKm(buyerLocation.lat, buyerLocation.lng, p.latitude!, p.longitude!)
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
      });

      const cartoKey = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
      const tileUrl = cartoKey
        ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(cartoKey)}`
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      const attribution = cartoKey
        ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

      L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);

      pinsLayerRef.current = L.layerGroup().addTo(map);
      buyerLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    void init();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        pinsLayerRef.current = null;
        buyerLayerRef.current = null;
      }
    };
  }, []);

  // Handle buyer click-to-set GIS location mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const onClick = (ev: import('leaflet').LeafletMouseEvent) => {
      if (!pickingBuyerPin) return;
      const lat = Number(ev.latlng.lat.toFixed(6));
      const lng = Number(ev.latlng.lng.toFixed(6));
      setBuyerLocation({ lat, lng, label: `Custom Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
      setPickingBuyerPin(false);
      setGeoMessage(`Your GIS reference pin is set at ${lat.toFixed(4)}, ${lng.toFixed(4)}.`);
      if (radiusKm === 0) setRadiusKm(15);
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [pickingBuyerPin, radiusKm]);

  // Draw buyer GIS pin & radius circle
  useEffect(() => {
    async function renderBuyerPin() {
      if (!buyerLayerRef.current || !mapRef.current) return;
      const L = (await import('leaflet')).default;
      const group = buyerLayerRef.current;
      group.clearLayers();
      if (!buyerLocation) return;

      L.circleMarker([buyerLocation.lat, buyerLocation.lng], {
        radius: 9,
        fillColor: '#2563EB',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip('Your Selected GIS Location', { direction: 'top' })
        .addTo(group);

      if (radiusKm > 0) {
        L.circle([buyerLocation.lat, buyerLocation.lng], {
          radius: radiusKm * 1000,
          color: '#2563EB',
          weight: 1.5,
          fillColor: '#2563EB',
          fillOpacity: 0.08,
        }).addTo(group);
      }

      mapRef.current.flyTo([buyerLocation.lat, buyerLocation.lng], radiusKm > 25 ? 10 : 12, { duration: 0.8 });
    }
    void renderBuyerPin();
  }, [buyerLocation, radiusKm]);

  // Render property pins (clicking opens rich photo-carousel preview popup)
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
        setBuyerLocation({ lat, lng, label: `My Device GPS (±${Math.round(pos.coords.accuracy)}m)` });
        if (radiusKm === 0) setRadiusKm(15);
        setLocating(false);
        setGeoMessage(`Showing properties nearest to your GPS location (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
      },
      (err) => {
        setLocating(false);
        setGeoMessage(err.message || 'Location permission denied. Click "Drop My Pin on Map" to choose manually.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const selectedPhotos = selectedProperty?.imageUrls?.length ? selectedProperty.imageUrls : [];
  const selectedDistKm =
    selectedProperty && buyerLocation && selectedProperty.latitude && selectedProperty.longitude
      ? haversineKm(buyerLocation.lat, buyerLocation.lng, selectedProperty.latitude, selectedProperty.longitude)
      : null;

  return (
    <section className="rounded-3xl border border-surface-border bg-white overflow-hidden shadow-sm">
      {/* Buyer GIS Location & Proximity Toolbar */}
      <div className="p-4 border-b border-surface-border bg-ebay-panel/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] text-white flex items-center justify-center">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">
                Interactive Property GIS Map ({mappedProperties.length} properties shown)
              </h2>
              <p className="text-[11px] text-ebay-muted">
                Set your GIS location to measure distance &amp; filter nearby homes, or click any pin to browse all photos.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseMyGps}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {locating ? 'Locating...' : 'Use My GPS'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPickingBuyerPin((v) => !v);
                setGeoMessage(
                  !pickingBuyerPin ? 'Click anywhere on the map below to set your target GIS location.' : null
                );
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold border transition ${
                pickingBuyerPin
                  ? 'bg-ebay-ink text-white border-ebay-ink'
                  : 'bg-white border-surface-border text-ebay-ink hover:bg-slate-50'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
              {pickingBuyerPin ? 'Tap Map Now...' : 'Drop My Pin on Map'}
            </button>

            {buyerLocation && (
              <>
                <select
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  aria-label="Distance radius filter"
                  className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-bold text-ebay-ink"
                >
                  <option value={0}>Any distance</option>
                  <option value={5}>Within 5 km</option>
                  <option value={15}>Within 15 km</option>
                  <option value={50}>Within 50 km</option>
                  <option value={120}>Within 120 km</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setBuyerLocation(null);
                    setRadiusKm(0);
                    setGeoMessage(null);
                  }}
                  className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Clear Pin
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-ebay-muted">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Solwezi', center: [-12.166, 26.402] as [number, number], zoom: 13 },
              { label: 'Manyama', center: [-12.3118, 25.8546] as [number, number], zoom: 14 },
              { label: 'Kalumbila', center: [-12.2737, 25.3805] as [number, number], zoom: 13 },
              { label: 'All NW', center: [-12.23, 25.92] as [number, number], zoom: 9 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => mapRef.current?.flyTo(b.center, b.zoom, { duration: 0.8 })}
                className="rounded-full bg-white border border-surface-border hover:border-[#198A00] px-2.5 py-0.5 font-semibold text-ebay-ink"
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {geoMessage && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900">
            {geoMessage}
          </div>
        )}
      </div>

      {/* Interactive Map + Rich Multi-Photo Property Popup Card */}
      <div className="relative">
        <div ref={mapElRef} className={`w-full h-[460px] z-0 ${pickingBuyerPin ? 'cursor-crosshair' : ''}`} />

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

            {/* Thumbnail Strip when multiple photos exist */}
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

            {/* Property Details & Actions */}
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
                      {selectedDistKm.toFixed(1)} km from your pin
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
    </section>
  );
}
