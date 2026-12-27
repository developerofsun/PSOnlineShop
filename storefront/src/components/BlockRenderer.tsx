import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { BlockDto, CategoryItem } from '@/lib/types';
import CategoryCarousel from './CategoryCarousel';
import DealsCountdown from './DealsCountdown';
import HeroSlider from './HeroSlider';
import ProductCard from './ProductCard';
import SmartLink from './SmartLink';

function CategoryTile({ c }: { c: CategoryItem }) {
  return (
    <Link
      href={`/products?categories=${encodeURIComponent(c.slug ?? '')}`}
      className="cat-tile group flex h-full flex-col items-center gap-2 text-center transition-colors hover:bg-white/70"
    >
      {c.imageUrl ? (
        // The square fills the card width; its size, padding and radius come from globals.css / the block settings.
        <span className="cat-square block overflow-hidden bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        </span>
      ) : (
        <span className="cat-square grid place-items-center bg-white font-display text-3xl text-brand-600" aria-hidden>
          {(c.name ?? '?').trim().charAt(0)}
        </span>
      )}
      <span className="text-[13px] leading-5 group-hover:text-brand-700">{c.name}</span>
    </Link>
  );
}

/** CSS variables for the square size, padding and radius picked for a category block in the admin. */
function categoryVars(d: Extract<BlockDto, { type: 'categories' }>['data']): React.CSSProperties {
  const style: Record<string, string> = {};
  if (d.tileWidth != null) style['--cat-w'] = `${d.tileWidth}px`;
  if (d.tileWidthMobile != null) style['--cat-w-m'] = `${d.tileWidthMobile}px`;
  // 0 means the picture fills the card.
  if (d.imageSize != null) style['--cat-img'] = d.imageSize === 0 ? '100%' : `${d.imageSize}px`;
  if (d.imageSizeMobile != null) style['--cat-img-m'] = d.imageSizeMobile === 0 ? '100%' : `${d.imageSizeMobile}px`;
  if (d.cardPadding != null) style['--cat-pad'] = `${d.cardPadding}px`;
  if (d.radius != null) style['--cat-radius'] = `${d.radius}px`;
  return style as React.CSSProperties;
}

/** Blocks limited to one kind of screen are hidden with CSS, so the page stays a server component. */
const deviceClass = (device: BlockDto['device']) =>
  device === 'desktop' ? 'hidden md:block' : device === 'mobile' ? 'md:hidden' : '';

/**
 * Background panels a block can be given in the admin (Pages → block → background). Each entry paints the
 * block's wrapper like a section on the home page; the dark ones turn the headings and links inside white.
 */
const BLOCK_BACKGROUNDS: Record<string, { surface: string; heading: string }> = {
  mint: {
    surface: 'bg-gradient-to-br from-brand-50 via-accent-50 to-brand-100 ring-1 ring-brand-100/70',
    heading: '',
  },
  green: {
    surface: 'bg-gradient-to-br from-brand-600 via-brand-700 to-brand-800 ring-1 ring-brand-900/20',
    heading: '[&_h2]:text-white [&_a]:text-white',
  },
  sand: {
    surface: 'bg-gradient-to-br from-accent-50 via-white to-brand-50 ring-1 ring-accent-100',
    heading: '',
  },
  dark: {
    surface: 'bg-gradient-to-br from-slate-800 to-slate-900 ring-1 ring-slate-900',
    heading: '[&_h2]:text-white [&_a]:text-white',
  },
};

/** Renders the blocks of a CMS page in order. Each block type maps to one section. */
export default function BlockRenderer({
  blocks,
  sectionBackground = null,
  sectionForeground = null,
  sliderStyle,
}: {
  blocks: BlockDto[];
  /** Global section colours from Settings; a block with its own background or text colour keeps it. */
  sectionBackground?: string | null;
  sectionForeground?: string | null;
  /** Slider size and spacing CSS variables from Settings (sliderStyle.ts). */
  sliderStyle?: React.CSSProperties;
}) {
  const t = useTranslations('home');

  return (
    <div className="space-y-12">
      {blocks.map((b) => {
        let node: React.ReactNode = null;

        switch (b.type) {
          case 'slider':
            node = <HeroSlider slides={b.data.slides} style={sliderStyle} />;
            break;

          case 'banner':
            node = (
              <SmartLink href={b.data.linkUrl} className="block overflow-hidden rounded-xl">
                <div
                  className={`flex min-h-[110px] items-center bg-cover bg-center p-6 text-white sm:min-h-[150px] sm:p-10 ${b.data.imageUrl ? '' : 'bg-accent-500'}`}
                  style={b.data.imageUrl ? { backgroundImage: `url(${JSON.stringify(b.data.imageUrl)})` } : undefined}
                >
                  {b.data.title && <h2 className="font-display text-2xl sm:text-4xl">{b.data.title}</h2>}
                </div>
              </SmartLink>
            );
            break;

          case 'text':
            node = b.data.text ? (
              <section className="mx-auto max-w-3xl whitespace-pre-line border-s-4 border-accent-500 ps-5 leading-8 text-slate-700">
                {b.data.text}
              </section>
            ) : null;
            break;

          case 'categories': {
            const gapStyle = b.data.gap != null ? { gap: `${b.data.gap}px` } : undefined;
            node = (
              <section className="cat-section" style={categoryVars(b.data)}>
                {b.data.title && (
                  <div className="section-title mb-3">
                    <h2>{b.data.title}</h2>
                  </div>
                )}
                <CategoryCarousel listStyle={gapStyle}>
                  {b.data.items.map((c) => (
                    <li key={c.id} className="cat-item shrink-0 snap-start">
                      <CategoryTile c={c} />
                    </li>
                  ))}
                </CategoryCarousel>
              </section>
            );
            break;
          }

          case 'products':
            node = (
              <section>
                <div className="section-title mb-3">
                  <h2>{b.data.title ?? ''}</h2>
                  <Link
                    href={b.data.categorySlug ? `/products?categories=${encodeURIComponent(b.data.categorySlug)}` : '/products'}
                    className="text-sm font-semibold text-brand-700 hover:underline"
                  >
                    {t('viewAll')}
                  </Link>
                </div>
                <DealsCountdown
                  dailyAt={b.data.dealDailyAt}
                  background={b.data.timerBackground}
                  foreground={b.data.timerForeground}
                  title={b.data.timerTitle}
                  sub={b.data.timerSub}
                />
                {/* Products scroll sideways like the shelves on the home page, instead of forming a tall grid. */}
                <CategoryCarousel>
                  {b.data.items.map((p) => (
                    <li key={p.id} className="w-[47%] shrink-0 snap-start sm:w-[31%] lg:w-[19%]">
                      <ProductCard product={p} />
                    </li>
                  ))}
                </CategoryCarousel>
              </section>
            );
            break;
        }

        if (!node) return null;
        const isImage = b.background === 'image';
        const bg = !isImage && b.background ? BLOCK_BACKGROUNDS[b.background] : undefined;
        // A gradient built in the admin arrives as ready CSS ("linear-gradient(135deg, #.., #..)"), not a preset name.
        const custom = !isImage && !bg && b.background ? b.background : null;
        // The API sends the picture in backgroundImage when the block background is "image" and leaves background empty.
        const backgroundImage = b.backgroundImage || null;
        const foreground = b.foreground || sectionForeground || null;
        // Blocks without their own background take the site-wide section background from the admin settings.
        const globalSection = !bg && !custom && !backgroundImage && !!sectionBackground;
        const hasPanel = !!(bg || custom || backgroundImage || globalSection);
        const className = [
          deviceClass(b.device),
          hasPanel && `rounded-2xl p-3 sm:p-4 ${bg ? `${bg.surface} ${bg.heading}` : 'ring-1 ring-slate-900/5'}`,
          backgroundImage && 'overflow-hidden',
          foreground && '[&_h2]:!text-[color:var(--block-fg)] [&_a]:!text-[color:var(--block-fg)]',
        ]
          .filter(Boolean)
          .join(' ');
        const style: React.CSSProperties & Record<`--${string}`, string> = {};
        if (custom) style.background = custom;
        if (globalSection && sectionBackground) style.background = sectionBackground;
        if (backgroundImage) {
          style.backgroundImage = `url(${JSON.stringify(backgroundImage)})`;
          style.backgroundSize = 'cover';
          style.backgroundPosition = 'center';
          style.backgroundRepeat = 'no-repeat';
        }
        if (foreground) {
          style['--block-fg'] = foreground;
          style.color = foreground;
        }
        return (
          <div key={b.id} className={className || undefined} style={Object.keys(style).length ? style : undefined}>
            {node}
          </div>
        );
      })}
    </div>
  );
}
