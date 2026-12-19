'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SlideDto } from '@/lib/types';
import { ChevronIcon } from './icons';
import SmartLink from './SmartLink';

// Flat solid colors for slides without an image (no gradients).
const FLAT = ['bg-brand-600', 'bg-accent-500', 'bg-brand-800'];

/**
 * Card carousel: one rounded card in the middle with a peek of the next slides on both sides (like a mobile
 * marketplace slider). The picture fills the card; text and button sit on a dark gradient at the bottom.
 * Works in RTL and LTR; swipe / scroll is native, arrows and dots are also available.
 */
export default function HeroSlider({ slides, intervalMs = 5500 }: { slides: SlideDto[]; intervalMs?: number }) {
  const t = useTranslations('common');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const slideEls = useRef<(HTMLDivElement | null)[]>([]);
  /** While a programmatic scroll runs, scroll events must not change the active index. */
  const scrollLock = useRef(0);

  // A slide can be limited to desktop or mobile (admin → sliders). Slides that do not belong to the current
  // screen are dropped from the loop, so autoplay never stops on an invisible slide.
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const apply = () => setIsDesktop(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  const visible = slides.filter((s) => {
    const device = s.style?.device ?? 'all';
    return device === 'all' || (device === 'desktop') === isDesktop;
  });
  const count = visible.length;
  const active = count === 0 ? 0 : ((index % count) + count) % count;

  useEffect(() => {
    if (paused || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), intervalMs);
    return () => clearInterval(id);
  }, [paused, count, intervalMs]);

  const go = useCallback(
    (i: number) => {
      if (count === 0) return;
      setIndex(((i % count) + count) % count);
    },
    [count],
  );

  /** Scrolls the active card to the middle of the row. scrollBy with measured centers works in RTL and LTR. */
  const center = useCallback((i: number, smooth: boolean) => {
    const sc = scroller.current;
    const el = slideEls.current[i];
    if (!sc || !el) return;
    const sr = sc.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const delta = er.left + er.width / 2 - (sr.left + sr.width / 2);
    if (Math.abs(delta) < 1) return;
    if (smooth) scrollLock.current = Date.now() + 700;
    sc.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Keep the active card in the middle when it changes (autoplay, arrows, dots).
  useEffect(() => {
    if (count === 0) return;
    center(active, true);
  }, [active, count, center]);

  // Sync the active index when the user scrolls/swipes by hand.
  function onScroll() {
    if (Date.now() < scrollLock.current) return;
    const sc = scroller.current;
    if (!sc) return;
    const sr = sc.getBoundingClientRect();
    const mid = sr.left + sr.width / 2;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const el = slideEls.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best !== active) setIndex(best);
  }

  if (count === 0) return null;

  return (
    <section
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      aria-roledescription="carousel"
    >
      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[5%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {visible.map((s, i) => {
          // Every appearance option is optional: a slide saved before these existed shows everything.
          const st = s.style ?? null;
          const showText = st?.showText ?? true;
          const showButton = st?.showButton ?? true;
          const showBackground = st?.showBackground ?? true;
          const align = st?.textAlign ?? 'start';
          const justify = align === 'center' ? 'items-center text-center' : align === 'end' ? 'items-end text-end' : 'items-start text-start';
          // The picture is the slide itself, not part of its styling: it stays visible whatever the appearance
          // switches say (turning "show background" off used to hide the image and leave an empty slide).
          const hasImage = !!s.imageUrl;
          // "Show background" only decides whether a slide *without* a picture gets a flat colour.
          const flatColor = showBackground && !s.imageUrl ? (st?.backgroundColor ?? null) : null;
          const hasButton = showButton && !!s.buttonText && !!s.linkUrl;
          // A slide with no picture, no colour, no text and no button would be invisible; the flat colour keeps it.
          const showFlat = !hasImage && !flatColor && (showBackground || (!showText && !hasButton));
          const showContent = showText || hasButton;

          return (
            <div
              key={i}
              ref={(el) => {
                slideEls.current[i] = el;
              }}
              className="w-[90%] shrink-0 snap-center"
            >
              <SmartLink
                href={s.linkUrl}
                className={`relative block aspect-[16/9] w-full overflow-hidden rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,.10)] md:aspect-[16/6] ${
                  showFlat ? FLAT[i % FLAT.length] : 'bg-slate-200'
                }`}
              >
                {hasImage ? (
                  <div
                    className="absolute inset-0 bg-cover bg-center bg-no-repeat"
                    style={{ backgroundImage: `url(${JSON.stringify(s.imageUrl)})` }}
                  />
                ) : (
                  flatColor ? <div className="absolute inset-0" style={{ backgroundColor: flatColor }} /> : null
                )}

                {showContent && (
                  <>
                    {/* Dark bottom fade so white text stays readable on any photo (or the overlay colour picked in the admin). */}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          st?.overlayColor ??
                          (hasImage ? 'linear-gradient(to top, rgba(0,0,0,.72) 0%, rgba(0,0,0,.28) 42%, rgba(0,0,0,0) 72%)' : undefined),
                      }}
                    />
                    <div className={`relative z-10 flex h-full w-full flex-col justify-end p-4 sm:p-8 ${justify}`}>
                      <div
                        className="max-w-[85%] space-y-1.5 sm:max-w-lg sm:space-y-2.5"
                        style={{ color: st?.textColor ?? '#ffffff' }}
                      >
                        {showText && s.title && (
                          <h2 className="font-display text-xl leading-snug drop-shadow-sm sm:text-4xl">{s.title}</h2>
                        )}
                        {showText && s.subtitle && (
                          <p className="text-xs leading-5 opacity-90 drop-shadow-sm sm:text-base">{s.subtitle}</p>
                        )}
                        {hasButton && (
                          <span
                            className="mt-1 inline-flex items-center justify-center rounded-full px-5 py-1.5 text-xs font-bold shadow-sm sm:mt-2 sm:px-7 sm:py-2 sm:text-sm"
                            style={{
                              backgroundColor: st?.buttonColor ?? '#ffffff',
                              color: st?.buttonTextColor ?? '#1a6e2e',
                            }}
                          >
                            {s.buttonText}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </SmartLink>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label={t('previous')}
            onClick={() => go(active - 1)}
            className="absolute start-[calc(5%+0.5rem)] top-1/2 z-20 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-700 shadow-md hover:bg-white md:h-10 md:w-10"
          >
            <ChevronIcon className="h-5 w-5 ltr:rotate-180" />
          </button>
          <button
            type="button"
            aria-label={t('next')}
            onClick={() => go(active + 1)}
            className="absolute end-[calc(5%+0.5rem)] top-1/2 z-20 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-700 shadow-md hover:bg-white md:h-10 md:w-10"
          >
            <ChevronIcon className="h-5 w-5 rtl:rotate-180" />
          </button>
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 gap-1.5">
            {visible.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`${i + 1}`}
                aria-current={i === active}
                onClick={() => setIndex(i)}
                className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                  i === active ? 'w-5 bg-white' : 'w-1.5 bg-white/60'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
