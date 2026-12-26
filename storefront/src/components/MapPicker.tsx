'use client';

import { useEffect, useRef } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import 'leaflet/dist/leaflet.css'; // bundled from node_modules: no CDN

export type LatLng = { lat: number; lng: number };

type Props = {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  /** Tile URL template, e.g. https://tile.openstreetmap.org/{z}/{x}/{y}.png (configurable in the admin settings). */
  tileUrl: string;
  center: LatLng;
  zoom: number;
  height?: number;
};

// ---------- Offline map of Iran ----------
// The base map is drawn right in the browser as an SVG (no tile server, no internet), so the picker always works —
// also in Iran when the public map servers answer 403/503 or are blocked. Online tile images are only added on top
// when the configured tile server works.

const BOUNDS = { south: 24.5, north: 40.5, west: 43.5, east: 64.0 };
const SIZE = 1000;

const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const Y_TOP = merc(BOUNDS.north);
const Y_BOTTOM = merc(BOUNDS.south);
const px = (lng: number) => ((lng - BOUNDS.west) / (BOUNDS.east - BOUNDS.west)) * SIZE;
const py = (lat: number) => ((Y_TOP - merc(lat)) / (Y_TOP - Y_BOTTOM)) * SIZE;
const poly = (points: [number, number][]) => points.map(([lat, lng]) => `${px(lng).toFixed(1)},${py(lat).toFixed(1)}`).join(' ');

/** Approximate border of Iran (clockwise from the north-west). */
const IRAN_BORDER: [number, number][] = [
  [39.7, 44.5], [39.5, 45.5], [39.2, 46.5], [38.9, 47.5], [38.4, 48.9],
  [38.0, 49.0], [37.2, 50.0], [36.7, 51.0], [36.9, 52.5], [36.7, 53.9],
  [37.4, 54.0], [38.0, 55.5], [38.5, 56.5], [38.2, 57.5], [37.5, 58.5],
  [37.0, 59.5], [36.5, 60.5], [36.0, 61.2], [35.3, 61.0], [34.5, 60.8],
  [33.5, 60.8], [32.5, 60.9], [31.5, 61.8], [31.0, 61.5], [30.5, 61.8],
  [29.5, 61.0], [28.5, 61.0], [27.5, 62.5], [26.5, 62.0], [25.5, 61.5],
  [25.0, 60.5], [25.2, 59.5], [25.2, 58.0], [26.5, 57.0], [27.0, 56.5],
  [27.1, 56.0], [26.5, 55.0], [26.7, 54.0], [27.1, 53.0], [27.5, 52.0],
  [28.5, 51.0], [29.5, 50.5], [30.2, 49.5], [30.0, 48.5], [29.8, 48.0],
  [30.5, 48.0], [31.0, 48.5], [31.5, 47.8], [32.0, 47.5], [32.5, 46.5],
  [33.0, 45.5], [33.5, 45.8], [34.5, 45.5], [35.5, 45.5], [36.5, 45.0],
  [37.5, 44.5], [38.5, 44.3], [39.3, 44.4],
];

const CASPIAN: [number, number][] = [
  [40.5, 49.0], [40.5, 53.5], [38.5, 53.8], [37.3, 53.9], [36.7, 53.9],
  [36.7, 51.5], [37.5, 50.5], [38.5, 49.6], [39.5, 49.0],
];

const SOUTH_SEA: [number, number][] = [
  [31.0, 48.2], [30.0, 48.5], [29.5, 50.0], [28.0, 50.8], [26.5, 51.2],
  [25.5, 52.5], [24.5, 54.0], [24.5, 64.0], [25.2, 61.5], [25.6, 57.0],
  [27.0, 56.5], [27.5, 53.0], [29.0, 51.0], [30.0, 50.5], [30.8, 49.5],
];

const CITIES: { name: string; lat: number; lng: number; big?: boolean }[] = [
  { name: 'تهران', lat: 35.6892, lng: 51.389, big: true },
  { name: 'مشهد', lat: 36.297, lng: 59.606, big: true },
  { name: 'اصفهان', lat: 32.654, lng: 51.668, big: true },
  { name: 'شیراز', lat: 29.591, lng: 52.584, big: true },
  { name: 'تبریز', lat: 38.08, lng: 46.291, big: true },
  { name: 'اهواز', lat: 31.32, lng: 48.67, big: true },
  { name: 'قم', lat: 34.64, lng: 50.876 },
  { name: 'کرج', lat: 35.84, lng: 50.94 },
  { name: 'کرمانشاه', lat: 34.314, lng: 47.065 },
  { name: 'رشت', lat: 37.28, lng: 49.589 },
  { name: 'ساری', lat: 36.565, lng: 53.06 },
  { name: 'گرگان', lat: 36.84, lng: 54.44 },
  { name: 'زاهدان', lat: 29.496, lng: 60.863 },
  { name: 'کرمان', lat: 30.283, lng: 57.078 },
  { name: 'یزد', lat: 31.897, lng: 54.367 },
  { name: 'بندرعباس', lat: 27.183, lng: 56.267 },
  { name: 'ارومیه', lat: 37.553, lng: 45.076 },
  { name: 'اردبیل', lat: 38.25, lng: 48.29 },
  { name: 'همدان', lat: 34.8, lng: 48.515 },
  { name: 'اراک', lat: 34.09, lng: 49.69 },
  { name: 'سنندج', lat: 35.315, lng: 46.999 },
  { name: 'بیرجند', lat: 32.866, lng: 59.221 },
  { name: 'بجنورد', lat: 37.47, lng: 57.33 },
  { name: 'بوشهر', lat: 28.968, lng: 50.838 },
  { name: 'ایلام', lat: 33.637, lng: 46.423 },
  { name: 'یاسوج', lat: 30.668, lng: 51.588 },
  { name: 'سمنان', lat: 35.572, lng: 53.397 },
  { name: 'قزوین', lat: 36.268, lng: 50.004 },
  { name: 'زنجان', lat: 36.676, lng: 48.479 },
  { name: 'خرم‌آباد', lat: 33.487, lng: 48.356 },
];

function offlineIranSvg(): string {
  const grid: string[] = [];
  for (let lat = 26; lat <= 40; lat += 2) {
    grid.push(`<line x1="0" y1="${py(lat).toFixed(1)}" x2="${SIZE}" y2="${py(lat).toFixed(1)}" stroke="#d6e2cf" stroke-width="1"/>`);
    grid.push(`<text x="6" y="${(py(lat) - 4).toFixed(1)}" font-size="13" fill="#9aa88f">${lat}°</text>`);
  }
  for (let lng = 44; lng <= 64; lng += 2) {
    grid.push(`<line x1="${px(lng).toFixed(1)}" y1="0" x2="${px(lng).toFixed(1)}" y2="${SIZE}" stroke="#d6e2cf" stroke-width="1"/>`);
    grid.push(`<text x="${(px(lng) + 4).toFixed(1)}" y="16" font-size="13" fill="#9aa88f">${lng}°</text>`);
  }
  const cities = CITIES.map((c) => {
    const x = px(c.lng).toFixed(1);
    const y = py(c.lat).toFixed(1);
    return (
      `<circle cx="${x}" cy="${y}" r="${c.big ? 5.5 : 3.8}" fill="${c.big ? '#134f21' : '#3f6b45'}" stroke="#fff" stroke-width="1.5"/>` +
      `<text x="${x}" y="${(Number(y) - 9).toFixed(1)}" text-anchor="middle" font-size="${c.big ? 17 : 14}" font-weight="${c.big ? 700 : 500}" fill="#27402b" paint-order="stroke" stroke="#f3f8ef" stroke-width="3">${c.name}</text>`
    );
  }).join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" font-family="Tahoma, Vazirmatn, sans-serif">` +
    `<rect width="${SIZE}" height="${SIZE}" fill="#eef4e9"/>` +
    grid.join('') +
    `<polygon points="${poly(SOUTH_SEA)}" fill="#cfe3ef"/>` +
    `<polygon points="${poly(CASPIAN)}" fill="#cfe3ef"/>` +
    `<polygon points="${poly(IRAN_BORDER)}" fill="#f8fbf5" stroke="#4f7a55" stroke-width="3" stroke-linejoin="round"/>` +
    cities +
    `<text x="${SIZE - 14}" y="${SIZE - 14}" text-anchor="end" font-size="15" fill="#6b7d63">نقشه آفلاین ایران</text>` +
    `</svg>`
  );
}

let cachedSvgUrl: string | null = null;
const offlineMapUrl = () => {
  if (!cachedSvgUrl) cachedSvgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(offlineIranSvg());
  return cachedSvgUrl;
};

/**
 * Map picker: click the map or drag the pin. Leaflet is bundled locally. The base map is a local SVG of Iran, so
 * the picker works offline and never depends on a tile server; when the configured online tiles load, they are
 * shown on top for street-level detail. Loaded client-side only (Leaflet needs `window`), see MapPickerLoader.
 */
export default function MapPicker({ value, onChange, tileUrl, center, zoom, height = 320 }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const placeRef = useRef<((p: LatLng) => void) | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const initial = useRef({ value, center, zoom });

  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import('leaflet');
      if (disposed || !el.current || mapRef.current) return;

      const { value: v, center: c, zoom: z } = initial.current;
      const map = L.map(el.current, {
        center: v ? [v.lat, v.lng] : [c.lat, c.lng],
        zoom: v ? Math.max(z, 16) : z,
        minZoom: 4,
        maxZoom: 19,
      });

      // Offline base map of Iran: always there, under the optional online tiles.
      const iranBounds = L.latLngBounds([BOUNDS.south, BOUNDS.west], [BOUNDS.north, BOUNDS.east]);
      const offline = L.imageOverlay(offlineMapUrl(), iranBounds, {
        pane: 'tilePane',
        interactive: false,
        attribution: 'نقشه آفلاین ایران',
      }).addTo(map);
      offline.bringToBack?.();

      // Online tiles (street detail). If the tile server fails (e.g. 403 or 503), the layer is removed and
      // the offline map stays; a partly loaded layer keeps the offline map visible where tiles are missing.
      if (tileUrl) {
        const tiles = L.tileLayer(tileUrl, {
          maxZoom: 19,
          // The storefront sends "Referrer-Policy: same-origin" (next.config.ts), which removes the Referer
          // from cross-origin tile requests. The public OSM tile server answers such requests with 403
          // ("Referer is required" by its tile usage policy), so every tile must send the page origin.
          referrerPolicy: 'origin',
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
        });
        let loaded = false;
        let errors = 0;
        tiles.on('tileload', () => {
          loaded = true;
        });
        tiles.on('tileerror', () => {
          errors += 1;
          // Several failed tiles in a row: the server is down or blocked; stop asking it.
          if (!loaded && errors >= 3 && map.hasLayer(tiles)) map.removeLayer(tiles);
        });
        tiles.addTo(map);
      }

      const icon = L.divIcon({ className: '', html: '<div class="map-pin"></div>', iconSize: [28, 34], iconAnchor: [14, 34] });

      const place = (p: LatLng) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([p.lat, p.lng]);
          return;
        }
        const m = L.marker([p.lat, p.lng], { icon, draggable: true }).addTo(map);
        m.on('dragend', () => {
          const ll = m.getLatLng();
          onChangeRef.current({ lat: ll.lat, lng: ll.lng });
        });
        markerRef.current = m;
      };
      placeRef.current = place;

      map.on('click', (e) => {
        const p = { lat: e.latlng.lat, lng: e.latlng.lng };
        place(p);
        onChangeRef.current(p);
      });

      mapRef.current = map;
      if (v) place(v);
      setTimeout(() => map.invalidateSize(), 250); // the map is usually opened inside a modal
    })();

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
      placeRef.current = null;
    };
  }, [tileUrl]);

  // The value can change from outside (e.g. "use my location").
  useEffect(() => {
    const map = mapRef.current;
    if (!value || !map || !placeRef.current) return;
    const cur = markerRef.current?.getLatLng();
    if (!cur || cur.lat !== value.lat || cur.lng !== value.lng) {
      placeRef.current(value);
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16));
    }
  }, [value]);

  // dir="ltr": Leaflet's panes and controls are laid out left-to-right even on RTL pages.
  return <div ref={el} dir="ltr" style={{ height }} className="z-0 w-full overflow-hidden rounded-md border border-slate-300" />;
}
