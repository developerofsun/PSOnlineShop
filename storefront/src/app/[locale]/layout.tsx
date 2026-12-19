import '@fontsource-variable/estedad';
import '@fontsource-variable/vazirmatn'; // fallback for any glyph Estedad lacks
import '../globals.css';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import AppBootstrap from '@/components/AppBootstrap';
import AssistantWidget from '@/components/AssistantWidget';
import DesignedFooter, { type PublicFooter } from '@/components/DesignedFooter';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import LocationPrompt from '@/components/LocationPrompt';
import { MapSettingsProvider } from '@/components/MapSettings';
import { PaymentSettingsProvider } from '@/components/PaymentSettings';
import MiniCart from '@/components/MiniCart';
import PwaRegister from '@/components/PwaRegister';
import QuickView from '@/components/QuickView';
import SearchDialog from '@/components/SearchDialog';
import SiteLoader from '@/components/SiteLoader';
import TestModeNotice from '@/components/TestModeNotice';
import MobileNav from '@/components/MobileNav';
import { isRtl, routing } from '@/i18n/routing';
import { apiGet } from '@/lib/api';
import { parseBottomMenu } from '@/lib/bottomMenu';
import { parseMapSettings } from '@/lib/mapSettings';
import { parseSectionColors, sectionVars } from '@/lib/sectionStyle';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = { themeColor: '#28a745', width: 'device-width', initialScale: 1 };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'common' });
  const settings = await apiGet<Record<string, string | null>>('/api/settings/public', 30);
  const siteName = settings?.[`site.name.${locale}`] || t('siteName');
  // Settings → Site information → site title: what the browser tab, the app name and search results show.
  // Empty falls back to the shop name.
  const siteTitle = settings?.[`site.title.${locale}`]?.trim() || siteName;
  return {
    title: { default: siteTitle, template: `%s | ${siteTitle}` },
    applicationName: siteTitle,
    appleWebApp: { capable: true, title: siteTitle, statusBarStyle: 'default' },
    // /favicon.ico serves the icon uploaded in the admin settings, or the bundled one (see app/favicon.ico/route.ts).
    // The home-screen icon must be a real PNG file, so it points at the bundled one.
    icons: { icon: '/favicon.ico', apple: '/app-icons/192' },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  const t = await getTranslations({ locale, namespace: 'common' });

  // Managed in the admin: fixed text "footer" (Content → Texts) and site settings (name, map options).
  const [footerText, settings, designedFooter] = await Promise.all([
    apiGet<{ text: string | null }>(`/api/content/texts/footer?lang=${locale}`, 60),
    apiGet<Record<string, string | null>>('/api/settings/public', 30),
    apiGet<PublicFooter>(`/api/content/footer?lang=${locale}`, 30),
  ]);
  const siteName = settings?.[`site.name.${locale}`] || t('siteName');
  const mapSettings = parseMapSettings(settings);
  const sectionColors = parseSectionColors(settings);
  const bottomMenu = parseBottomMenu(settings?.['site.bottom_menu']);
  // Feature switches from the admin settings (on unless explicitly turned off)
  const shop3d = settings?.['site.shop3d_enabled'] !== 'false';
  const assistant = settings?.['site.assistant_enabled'] !== 'false';
  const logoUrl = settings?.['site.logo_url'] || null; // chosen by the admin (Settings → Site information)
  // Test/demo mode (Admin → Settings): ribbon on every page, one-time signup modal, checkout warning.
  const testMode = settings?.['site.test_mode_enabled'] === 'true';
  const testRibbon = settings?.[`site.test_mode_ribbon.${locale}`] || t('testRibbon');

  // Payments on/off (Admin → Settings → Payments). When off, checkout is paused everywhere.
  const paymentEnabled = settings?.['site.payment_enabled'] !== 'false';

  // Page loader (Admin → Settings → Loader). The colours are checked by the component, so a bad value
  // falls back to the default instead of breaking the page.
  const loaderEnabled = settings?.['site.loader_enabled'] !== 'false';
  const loaderScope: 'home' | 'all' = settings?.['site.loader_scope'] === 'all' ? 'all' : 'home';
  const loaderText = settings?.[`site.loader_text.${locale}`]?.trim() || t('loading');

  return (
    <html lang={locale} dir={isRtl(locale) ? 'rtl' : 'ltr'}>
      {/* Column layout: <main> grows, so the footer sits at the bottom even on short pages.
          pb-24 keeps content clear of the phone bottom menu and the mobile cart bar. */}
      {/* suppressHydrationWarning: browser extensions (ColorZilla, Grammarly...) inject attributes into <body> */}
      <body suppressHydrationWarning className="flex min-h-screen flex-col pb-24 md:pb-0" style={sectionVars(sectionColors)}>
        <NextIntlClientProvider messages={messages}>
          <PaymentSettingsProvider enabled={paymentEnabled}>
            <MapSettingsProvider value={mapSettings}>
              {testMode && <TestModeNotice ribbon={testRibbon} />}
              <Header siteName={siteName} supportText={footerText?.text} shop3d={shop3d} logoUrl={logoUrl} />
              <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">{children}</main>
              {/* The footer designer (admin → Content → Footer designer) takes over once it has been saved and is active. */}
              {designedFooter ? (
                <DesignedFooter footer={designedFooter} siteName={siteName} logoUrl={logoUrl} />
              ) : (
                <Footer siteName={siteName} text={footerText?.text} logoUrl={logoUrl} />
              )}
              <MiniCart />
              <QuickView />
              <SearchDialog />
              <MobileNav support={assistant} config={bottomMenu} />
              <LocationPrompt />
              {assistant && <AssistantWidget />}
              {loaderEnabled && (
                <SiteLoader
                  scope={loaderScope}
                  text={loaderText}
                  background={settings?.['site.loader_bg_color'] ?? ''}
                  color={settings?.['site.loader_text_color'] ?? ''}
                  accent={settings?.['site.loader_accent_color'] ?? ''}
                />
              )}
              <PwaRegister />
              <AppBootstrap />
            </MapSettingsProvider>
          </PaymentSettingsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
