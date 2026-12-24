export type PotaiBasemapId = 'carto_voyager' | 'carto_positron' | 'satellite' | 'osm_standard';

export interface BasemapDef {
  id: PotaiBasemapId;
  label: string;
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
}

export function getPotaiBasemap(id: PotaiBasemapId): BasemapDef {
  const customUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim();
  const cartoKey = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();

  if (id === 'carto_voyager') {
    const base = customUrl || 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
    return {
      id,
      label: 'CARTO Streets',
      url: cartoKey && !base.includes('key=') ? `${base}?key=${encodeURIComponent(cartoKey)}` : base,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20,
      maxNativeZoom: 19,
    };
  }

  if (id === 'carto_positron') {
    const base = 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
    return {
      id,
      label: 'CARTO Light',
      url: cartoKey ? `${base}?key=${encodeURIComponent(cartoKey)}` : base,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20,
      maxNativeZoom: 19,
    };
  }

  if (id === 'satellite') {
    return {
      id,
      label: 'Satellite',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
      maxZoom: 20,
      maxNativeZoom: 17,
    };
  }

  return {
    id: 'osm_standard',
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 20,
    maxNativeZoom: 19,
  };
}

export const ALL_BASEMAP_OPTIONS: Array<{ id: PotaiBasemapId; label: string }> = [
  { id: 'carto_voyager', label: 'CARTO Streets' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'carto_positron', label: 'CARTO Light' },
  { id: 'osm_standard', label: 'OSM' },
];

export function hasConfiguredCartoKey(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim());
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceLabel(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(2)} km`;
}
