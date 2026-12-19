import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import AddToCart from '@/components/AddToCart';
import Price from '@/components/Price';
import ProductGallery from '@/components/ProductGallery';
import ProductReviews from '@/components/ProductReviews';
import { CompareButton, FavButton } from '@/components/ProductToggles';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { apiGet } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import type { ProductDetail, ProductReviews as Reviews } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: string; slug: string }> };

const load = (slug: string, locale: string) =>
  apiGet<ProductDetail>(`/api/catalog/products/${encodeURIComponent(decodeURIComponent(slug))}?lang=${locale}`);

// Approved reviews. Disabled reviews come back as an empty, disabled result, never as an error.
// Not cached: turning reviews on or off in the admin must show at the next page load.
const loadReviews = (slug: string) =>
  apiGet<Reviews>(`/api/catalog/products/${encodeURIComponent(decodeURIComponent(slug))}/reviews`, 0);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await load(slug, locale);
  if (!p) return {};
  return {
    title: p.seoTitle || p.name,
    description: p.seoDescription || p.shortDescription || undefined,
    alternates: {
      languages: Object.fromEntries(
        routing.locales.filter((l) => p.alternates[l]).map((l) => [l, `/${l}/products/${encodeURIComponent(p.alternates[l])}`]),
      ),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const p = await load(slug, locale);
  if (!p) notFound();
  const t = await getTranslations({ locale, namespace: 'products' });
  const tc = await getTranslations({ locale, namespace: 'common' });
  const [reviewsRaw, settings] = await Promise.all([
    loadReviews(slug),
    apiGet<Record<string, string | null>>('/api/settings/public', 30),
  ]);
  const reviews = reviewsRaw ?? { enabled: false, average: null, count: 0, distribution: [0, 0, 0, 0, 0], items: [] };
  // Fields chosen in Admin → Settings → Shop. Everything is shown unless turned off.
  const show = (key: string) => settings?.[key] !== 'false';
  const showSku = show('site.product_show_sku');
  const showStock = show('site.product_show_stock');
  const showScore = reviews.enabled && reviews.count > 0 && reviews.average != null && show('site.product_show_rating');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    sku: p.sku,
    description: p.shortDescription ?? undefined,
    // Search engines show the score only while the shop keeps reviews on.
    aggregateRating: showScore
      ? { '@type': 'AggregateRating', ratingValue: reviews.average, reviewCount: reviews.count, bestRating: 5, worstRating: 1 }
      : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'IRT',
      price: p.salePrice ?? p.price,
      availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <>
    <article className="grid gap-8 md:grid-cols-2">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <div className="space-y-3">
        {/* Hover zoom on desktop; a tap opens the full-screen viewer with pinch zoom. */}
        <ProductGallery images={p.images} name={p.name} />
      </div>

      <div className="space-y-4">
        {p.category && show('site.product_show_category') && (
          <Link
            href={`/products?category=${encodeURIComponent(p.category.slug ?? '')}`}
            className="text-sm text-brand-600 hover:underline"
          >
            {p.category.name}
          </Link>
        )}
        {show('site.product_show_name') && (
          <h1 className="font-display text-3xl leading-snug text-slate-900">{p.name}</h1>
        )}
        {showScore && (
          // Score as a number and a filled bar. Stars are deliberately not used.
          <a href="#reviews" className="flex flex-wrap items-center gap-2 text-sm text-slate-600 hover:text-brand-700">
            <span className="font-bold text-slate-900">{formatNumber(reviews.average!, locale)}</span>
            <span>{t('reviewsOf5')}</span>
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
              <span className="block h-full rounded-full bg-brand-600" style={{ width: `${(reviews.average! / 5) * 100}%` }} />
            </span>
            <span className="text-xs text-slate-500">{t('reviewsCount', { count: reviews.count })}</span>
          </a>
        )}
        {show('site.product_show_price') && (
          <div className="text-lg">
            <Price size="lg" price={p.price} salePrice={p.salePrice} />
          </div>
        )}
        {(showSku || showStock) && (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
            {showSku && (
              <span>
                {t('sku')}: {p.sku}
              </span>
            )}
            {showStock && (
              <span className={`font-semibold ${p.stock > 0 ? 'text-brand-700' : 'text-sale'}`}>{p.stock > 0 ? tc('inStock') : tc('outOfStock')}</span>
            )}
          </p>
        )}
        {p.shortDescription && show('site.product_show_short_description') && (
          <p className="text-slate-700">{p.shortDescription}</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <AddToCart productId={p.id} slug={p.slug} name={p.name} price={p.salePrice ?? p.price} image={p.images[0] ?? null} stock={p.stock} />
          <FavButton productId={p.id} className="h-11 w-11" />
          <CompareButton productId={p.id} className="h-11 w-11" />
        </div>
        {p.description && show('site.product_show_description') && (
          // Description is plain text here. If you later allow HTML from the admin editor, sanitize it first.
          <div className="whitespace-pre-line border-t border-slate-200 pt-4 text-slate-700">{p.description}</div>
        )}
      </div>
    </article>

    <div id="reviews" className="scroll-mt-24">
      <ProductReviews slug={p.slug} data={reviews} />
    </div>
    </>
  );
}
