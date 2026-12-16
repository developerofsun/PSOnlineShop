import { NextRequest, NextResponse } from 'next/server';

/**
 * Reverse geocoding proxy: turns a map point into a street address with OpenStreetMap Nominatim.
 * Runs on our server (no browser CORS / CSP problem), fails fast, and the client falls back to the
 * nearest known city when Nominatim is slow, blocked, or offline. Only a coarse area is returned.
 */
export const dynamic = 'force-dynamic';

type NominatimAddress = {
  road?: string;
  pedestrian?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  house_number?: string;
};

export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const lang = req.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'fa';
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: 'موقعیت نامعتبر است.' }, { status: 400 });
  }

  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1` +
      `&accept-language=${lang}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'OnShop/1.0 (storefront map address)' },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) return NextResponse.json({ text: null });
    const data = (await res.json()) as { display_name?: string; address?: NominatimAddress };
    const a = data.address ?? {};
    const parts = [
      a.state,
      a.city ?? a.town ?? a.village ?? a.county,
      a.neighbourhood ?? a.suburb,
      a.road ?? a.pedestrian,
      a.house_number,
    ].filter((s): s is string => Boolean(s && s.trim()));

    const text = parts.length > 0 ? parts.join('، ') : data.display_name?.trim() || null;
    return NextResponse.json({
      text,
      city: a.city ?? a.town ?? a.village ?? a.county ?? null,
      province: a.state ?? null,
    });
  } catch {
    return NextResponse.json({ text: null });
  }
}
