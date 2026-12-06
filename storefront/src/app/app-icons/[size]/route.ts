import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { API_URL, apiGet } from '@/lib/api';

// The icons the installed app (and iOS home screen) uses. Browsers refuse an icon whose declared size does not
// match its pixels, so the image uploaded in admin → Settings (site.favicon_url, else the logo) is decoded and
// re-encoded as a real PNG at exactly the size the manifest asks for. Android shows 192/512, and the maskable one
// keeps the artwork inside the safe circle.

export const dynamic = 'force-dynamic';

const SIZES: Record<string, { px: number; maskable: boolean }> = {
  '192': { px: 192, maskable: false },
  '512': { px: 512, maskable: false },
  'maskable-512': { px: 512, maskable: true },
};

/** The uploaded icon, or the bundled PNG when the admin has not chosen one (or it cannot be read). */
async function source(): Promise<Buffer | null> {
  const settings = await apiGet<Record<string, string | null>>('/api/settings/public', 30);
  const uploaded = settings?.['site.favicon_url'] || settings?.['site.logo_url'];
  if (uploaded && uploaded.startsWith('/uploads/') && !uploaded.includes('..')) {
    try {
      const res = await fetch(`${API_URL}${uploaded}`, { cache: 'no-store' });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // fall through to the bundled icon
    }
  }
  try {
    return await readFile(path.join(process.cwd(), 'public', 'icons', 'icon-512.png'));
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const target = SIZES[size];
  if (!target) return new Response(null, { status: 404 });

  const image = await source();
  if (!image) return new Response(null, { status: 404 });

  try {
    const pipeline = sharp(image);
    let png: Buffer;
    if (target.maskable) {
      // Shrunk into the safe zone, then padded with the brand green so the launcher can crop it to a circle.
      // The padding is split so the result is exactly the declared size (the installer rejects an off-by-one).
      const inner = Math.round(target.px * 0.78);
      const pad = target.px - inner;
      const top = Math.floor(pad / 2);
      png = await pipeline
        .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .extend({ top, bottom: pad - top, left: top, right: pad - top, background: '#28a745' })
        .flatten({ background: '#28a745' })
        .png()
        .toBuffer();
    } else {
      png = await pipeline.resize(target.px, target.px, { fit: 'cover', position: 'center' }).png().toBuffer();
    }

    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
