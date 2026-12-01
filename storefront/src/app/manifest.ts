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
    start_url: '/fa',
    scope: '/',
    display: 'standalone',
    background_color: '#fefdfb',
    theme_color: '#28a745',
    icons: [
      // Uploaded in the admin (site.favicon_url) or the bundled icon; see app/favicon.ico/route.ts.
      { src: '/favicon.ico', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
