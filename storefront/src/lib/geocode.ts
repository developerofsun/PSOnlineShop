'use client';

/** The result of turning a map point into text: a full address (or a city + coordinates fallback). */
export type PlaceText = { text: string; city: string | null; province: string | null };

type City = { name: string; nameEn: string; lat: number; lng: number };

/** Main cities of Iran, used as the offline fallback when reverse geocoding is not reachable. */
const CITIES: City[] = [
  { name: 'تهران', nameEn: 'Tehran', lat: 35.6892, lng: 51.389 },
  { name: 'مشهد', nameEn: 'Mashhad', lat: 36.297, lng: 59.606 },
  { name: 'اصفهان', nameEn: 'Isfahan', lat: 32.654, lng: 51.668 },
  { name: 'شیراز', nameEn: 'Shiraz', lat: 29.591, lng: 52.584 },
  { name: 'تبریز', nameEn: 'Tabriz', lat: 38.08, lng: 46.291 },
  { name: 'اهواز', nameEn: 'Ahvaz', lat: 31.32, lng: 48.67 },
  { name: 'قم', nameEn: 'Qom', lat: 34.64, lng: 50.876 },
  { name: 'کرج', nameEn: 'Karaj', lat: 35.84, lng: 50.94 },
  { name: 'کرمانشاه', nameEn: 'Kermanshah', lat: 34.314, lng: 47.065 },
  { name: 'رشت', nameEn: 'Rasht', lat: 37.28, lng: 49.589 },
  { name: 'ساری', nameEn: 'Sari', lat: 36.565, lng: 53.06 },
  { name: 'گرگان', nameEn: 'Gorgan', lat: 36.84, lng: 54.44 },
  { name: 'زاهدان', nameEn: 'Zahedan', lat: 29.496, lng: 60.863 },
  { name: 'کرمان', nameEn: 'Kerman', lat: 30.283, lng: 57.078 },
  { name: 'یزد', nameEn: 'Yazd', lat: 31.897, lng: 54.367 },
  { name: 'بندرعباس', nameEn: 'Bandar Abbas', lat: 27.183, lng: 56.267 },
  { name: 'ارومیه', nameEn: 'Urmia', lat: 37.553, lng: 45.076 },
  { name: 'اردبیل', nameEn: 'Ardabil', lat: 38.25, lng: 48.29 },
  { name: 'همدان', nameEn: 'Hamadan', lat: 34.8, lng: 48.515 },
  { name: 'اراک', nameEn: 'Arak', lat: 34.09, lng: 49.69 },
  { name: 'سنندج', nameEn: 'Sanandaj', lat: 35.315, lng: 46.999 },
  { name: 'بیرجند', nameEn: 'Birjand', lat: 32.866, lng: 59.221 },
  { name: 'بجنورد', nameEn: 'Bojnord', lat: 37.47, lng: 57.33 },
  { name: 'بوشهر', nameEn: 'Bushehr', lat: 28.968, lng: 50.838 },
  { name: 'ایلام', nameEn: 'Ilam', lat: 33.637, lng: 46.423 },
  { name: 'یاسوج', nameEn: 'Yasuj', lat: 30.668, lng: 51.588 },
  { name: 'سمنان', nameEn: 'Semnan', lat: 35.572, lng: 53.397 },
  { name: 'قزوین', nameEn: 'Qazvin', lat: 36.268, lng: 50.004 },
  { name: 'زنجان', nameEn: 'Zanjan', lat: 36.676, lng: 48.479 },
  { name: 'خرم‌آباد', nameEn: 'Khorramabad', lat: 33.487, lng: 48.356 },
  { name: 'قشم', nameEn: 'Qeshm', lat: 26.95, lng: 56.27 },
  { name: 'کیش', nameEn: 'Kish', lat: 26.53, lng: 53.98 },
];

function nearestCity(lat: number, lng: number): City {
  let best = CITIES[0];
  let bestD = Infinity;
  for (const c of CITIES) {
    const d = (c.lat - lat) ** 2 + ((c.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/** Always returns something written: nearest city + coordinates when nothing else is available. */
export function fallbackAddress(lat: number, lng: number, en = false): PlaceText {
  const c = nearestCity(lat, lng);
  const name = en ? c.nameEn : c.name;
  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  return { text: `${name} — ${coords}`, city: name, province: null };
}

/**
 * Turns the selected map point into an address text. Uses our /api/geocode proxy when the internet is
 * available; otherwise (or if it is slow) returns the nearest city and coordinates, so the address
 * field is always filled and the point is saved with the delivery.
 */
export async function describePoint(lat: number, lng: number, en = false): Promise<PlaceText> {
  try {
    const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}&lang=${en ? 'en' : 'fa'}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as { text?: string | null; city?: string | null; province?: string | null };
      if (data.text && data.text.trim()) {
        return {
          text: data.text.trim(),
          city: data.city?.trim() || nearestCity(lat, lng).name,
          province: data.province?.trim() || null,
        };
      }
    }
  } catch {
    /* offline or blocked: use the local fallback */
  }
  return fallbackAddress(lat, lng, en);
}
