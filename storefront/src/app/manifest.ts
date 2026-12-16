import type { MetadataRoute } from 'next';
import { apiGet } from '@/lib/api';

/**
 * Installed-app name: the site title from the admin (Settings → Site information), falling back to the shop
 * name, then to the built-in text. The manifest describes the default (Persian) entry point.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await apiGet<Record<string, string | null>>('/api/settings/public', 30);
  const siteName = settings?.['site.name.fa']?.trim() || 'فروشگاه من';
  const title = settings?.['site.title.fa']?.trim() || siteName;
  const description = settings?.['site.description.fa']?.trim() || 'فروشگاه آنلاین';

  return {
    name: title,
    short_name: siteName,
    description,
    lang: 'fa',
    dir: 'rtl',
    id: '/fa',
    start_url: '/fa',
    scope: '/',
    display: 'standalone',
    background_color: '#fefdfb',
    theme_color: '#28a745',
    // The installed app's icon: the image uploaded in admin → Settings, re-encoded as a real PNG at exactly the
    // declared pixel size (see app/app-icons/[size]/route.ts). An icon with the wrong size, or one that answers
    // with a redirect, is skipped by the installer, which then draws its own letter monogram instead.
    icons: [
      { src: '/app-icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-icons/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
