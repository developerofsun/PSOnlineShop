import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { API_URL, apiGet } from '@/lib/api';

// The browser tab icon. No static favicon.ico ships with the app, so this route always answers, and
// /favicon.ico is excluded from the locale middleware (see proxy.ts).
// The image is the one uploaded in admin → Settings → Site information (site.favicon_url); the bundled icon
// /icons/icon-192.png is used when that setting is empty.

const BUNDLED = '/icons/icon-192.png';

/** The bundled icon straight from disk: no redirect and no second request through the dev server. */
async function bundledIcon() {
  try {
    const file = await readFile(path.join(process.cwd(), 'public', 'icons', 'icon-192.png'));
    return new Response(file, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } });
  } catch {
    return null;
  }
}

export async function GET() {
  const settings = await apiGet<Record<string, string | null>>('/api/settings/public', 30);
  const uploaded = settings?.['site.favicon_url'];

  // The image bytes are returned instead of a redirect: the browser then gets a real image with its own
  // content type from /favicon.ico, which some browsers ignore when the response is a redirect.
  if (uploaded && uploaded.startsWith('/uploads/') && !uploaded.includes('..')) {
    try {
      const res = await fetch(`${API_URL}${uploaded}`, { cache: 'no-store' });
      if (res.ok) {
        const type = res.headers.get('content-type') ?? '';
        const bytes = Buffer.from(await res.arrayBuffer());
        // Browsers do not agree on every format for a tab icon (the upload may be a .webp), so it is
        // re-encoded as PNG, which they all accept.
        if (type.includes('png') || type.includes('icon') || type.includes('svg')) {
          return new Response(bytes, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' } });
        }
        try {
          const png = await sharp(bytes).png().toBuffer();
          return new Response(new Uint8Array(png), {
            headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
          });
        } catch {
          return new Response(bytes, { headers: { 'Content-Type': type || 'image/png', 'Cache-Control': 'public, max-age=3600' } });
        }
      }
    } catch {
      // fall through to the bundled icon
    }
  }

  return (
    (await bundledIcon()) ??
    new Response(null, { status: 307, headers: { Location: BUNDLED } })
  );
}
