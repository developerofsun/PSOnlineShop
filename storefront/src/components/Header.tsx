import { getLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { apiGet } from '@/lib/api';
import type { CategoryItem } from '@/lib/types';
import CategoryNav from './CategoryNav';
import DeliveryBar from './DeliveryBar';
import HeaderActions from './HeaderActions';
import { headerVars, parseHeaderStyle } from './headerStyle';
import SearchBox from './SearchBox';

/** Three tiers, like a supermarket site: delivery strip, main bar (logo, search, cart), category bar. */
export default async function Header({
  siteName,
  supportText,
  shop3d = false,
  logoUrl = null,
}: {
  siteName: string;
  supportText?: string | null;
  shop3d?: boolean;
  /** Local /uploads/... image chosen in the admin settings; without it the first letter of the name is shown. */
  logoUrl?: string | null;
}) {
  const locale = await getLocale();
  const [categories, settings] = await Promise.all([
    apiGet<CategoryItem[]>(`/api/catalog/categories?lang=${locale}`, 60).then((c) => c ?? []),
    apiGet<Record<string, string | null>>('/api/settings/public', 30),
  ]);
  const style = parseHeaderStyle(settings ?? null);
  const searchFixed = style.searchWidth > 0;
  // The thin strip above the header is optional and its two texts are editable (Settings → Header).
  const stripEnabled = settings?.['site.strip_enabled'] !== 'false';
  const stripText = settings?.[`site.strip_text.${locale}`];
  const stripNote = settings?.[`site.strip_note.${locale}`];
  const stripLanguage = settings?.['site.strip_lang_visible'] !== 'false';
  // Top strip look (Settings → Header): colours, bar image and height; empty keeps the header colour.
  const stripBg = settings?.['site.strip_bg_color']?.trim() || null;
  const stripTextColor = settings?.['site.strip_text_color']?.trim() || null;
  const stripImage = settings?.['site.strip_bg_image']?.trim() || null;
  const stripHeightRaw = Number(settings?.['site.strip_height'] ?? 0);
  const stripHeight = Number.isFinite(stripHeightRaw) && stripHeightRaw > 0 ? Math.min(120, Math.max(24, stripHeightRaw)) : 0;

  // Content switches and texts from the admin (Settings → Header). Everything is on unless turned off.
  const showName = settings?.['site.header_show_name'] !== 'false';
  const showSearch = settings?.['site.header_search_enabled'] !== 'false';
  const showCategories = settings?.['site.header_categories_enabled'] !== 'false';
  const sticky = settings?.['site.header_sticky'] !== 'false';
  const tagline = settings?.[`site.header_tagline.${locale}`]?.trim() || '';

  return (
    // Sizes and colours come from the admin (Settings → Header); the CSS variables are read in globals.css.
    <div className="site-header" style={headerVars(style)}>
      {stripEnabled && (
        <DeliveryBar
          supportText={supportText}
          text={stripText}
          note={stripNote}
          showLanguage={stripLanguage}
          bgColor={stripBg}
          textColor={stripTextColor}
          bgImage={stripImage}
          height={stripHeight}
        />
      )}
      {/* Only the main bar sticks to the top while scrolling (optional on desktop, Settings → Header).
          On phones the whole header stays on screen, so the cart button at the top is always in reach
          (globals.css); the mobile cart bar was removed for that reason. */}
      <div className={`site-header-bar ${sticky ? 'sticky top-0 z-40' : 'relative'} border-b border-slate-200`}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2 md:gap-x-4 md:gap-y-2 md:px-4 md:py-2.5">
          <Link href="/" className="flex min-w-0 shrink items-center gap-2 text-brand-700" aria-label={siteName}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="site-header-logo-img w-auto object-contain" />
            ) : null}
            {/* The name is optional (a logo can stand alone); with no logo it is always shown so the link is visible. */}
            {(showName || !logoUrl) && (
              <span className={`site-header-name flex flex-col font-display leading-tight ${logoUrl ? 'hidden lg:flex' : ''}`}>
                <span>{siteName}</span>
                {tagline && <span className="site-header-tagline font-sans font-normal">{tagline}</span>}
              </span>
            )}
          </Link>
          {showSearch && (
            <div
              className={`site-header-search hidden md:flex ${searchFixed ? '' : 'md:flex-1'}`}
              data-hdr-search={searchFixed ? 'fixed' : 'flex'}
            >
              <SearchBox />
            </div>
          )}
          <div className="ms-auto md:ms-0">
            <HeaderActions searchEnabled={showSearch} />
          </div>
        </div>
      </div>
      {showCategories && <CategoryNav categories={categories} shop3d={shop3d} />}
    </div>
  );
}
