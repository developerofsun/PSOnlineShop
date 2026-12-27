'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SlideDto } from '@/lib/types';
import SmartLink from './SmartLink';

// Flat solid colors for slides without an image (no gradients).
const FLAT = ['bg-brand-600', 'bg-accent-500', 'bg-brand-800'];

/**
 * Card carousel: one rounded card in the middle with a peek of the next slides on both sides (like a mobile
 * marketplace slider). The picture fills the card; text and button sit on a dark gradient at the bottom.
 * Works in RTL and LTR; swipe / scroll is native, dots are also available.
 *
 * Infinite loop: the row is rendered with a copy of the last slide before and a copy of the first slide after the
 * real slides. When a copy comes to the middle (autoplay or swipe), the row jumps without animation to the real
 * slide it copies. That jump is invisible because both cards look the same.
 */
export default function HeroSlider({
  slides,
  intervalMs = 5500,
  style,
}: {
  slides: SlideDto[];
  intervalMs?: number;
  /** Size and spacing CSS variables from Settings (sliderStyle.ts); absent keeps the defaults. */
  style?: React.CSSProperties;
}) {
  const [paused, setPaused] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const slideEls = useRef<(HTMLDivElement | null)[]>([]);
  /** Position in the rendered row: 0 = copy of last, 1..count = real slides, count+1 = copy of first. */
  const [pos, setPos] = useState(1);
  const posRef = useRef(pos);
  posRef.current = pos;
  const settleTimer = useRef<number | null>(null);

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
  const loop = count > 1;
  // Real slides with a copy of the last one before them and a copy of the first one after them.
  const track = loop ? [visible[count - 1], ...visible, visible[0]] : visible;
  const active = count === 0 ? 0 : loop ? (((pos - 1) % count) + count) % count : 0;

  /** Scrolls a card to the middle of the row. Works in RTL and LTR because it measures on-screen positions. */
  const scrollToPos = useCallback((p: number, smooth: boolean) => {
    const sc = scroller.current;
    const el = slideEls.current[p];
    if (!sc || !el) return;
    const sr = sc.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const delta = er.left + er.width / 2 - (sr.left + sr.width / 2);
    if (Math.abs(delta) < 1) return;
    sc.scrollTo({ left: sc.scrollLeft + delta, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  /** Moves to a position in the rendered row and marks it as current. */
  const goPos = useCallback(
    (p: number, smooth: boolean) => {
      posRef.current = p;
      setPos(p);
      scrollToPos(p, smooth);
    },
    [scrollToPos],
  );

  /** If a copy is showing, jump without animation to the real slide it copies. */
  const realign = useCallback((): number => {
    const cur = posRef.current;
    if (!loop) return cur;
    if (cur === 0 || cur === count + 1) {
      const real = cur === 0 ? count : 1;
      posRef.current = real;
      setPos(real);
      scrollToPos(real, false);
      return real;
    }
    return cur;
  }, [count, loop, scrollToPos]);

  /** After a scroll stops (autoplay, swipe or arrows), snap the state to the card in the middle and realign. */
  const settle = useCallback(() => {
    const sc = scroller.current;
    if (!sc || count === 0) return;
    const sr = sc.getBoundingClientRect();
    const mid = sr.left + sr.width / 2;
    let best = posRef.current;
    let bestDist = Infinity;
    for (let i = 0; i < track.length; i++) {
      const el = slideEls.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best !== posRef.current) {
      posRef.current = best;
      setPos(best);
    }
    realign();
  }, [count, realign, track.length]);

  // First render and every time the set of slides changes: start on the first real slide.
  useEffect(() => {
    const p = count > 1 ? 1 : 0;
    posRef.current = p;
    setPos(p);
    const id = requestAnimationFrame(() => scrollToPos(p, false));
    return () => cancelAnimationFrame(id);
  }, [count, isDesktop, scrollToPos]);

  // Autoplay: advance through the rendered row, including the copies, so the loop never stops at an end.
  useEffect(() => {
    if (paused || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      const cur = realign();
      goPos(cur + 1, true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [paused, count, intervalMs, realign, goPos]);

  // Sync the state after the user swipes or scrolls by hand. A short wait collects the scroll events of one move.
  function onScroll() {
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      settle();
    }, 140);
  }

  useEffect(
    () => () => {
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
    },
    [],
  );

  function goTo(i: number) {
    if (count < 2) return;
    // Start from the real slide, so a click while a copy shows does not scroll through the whole row.
    realign();
    goPos(i + 1, true);
  }

  if (count === 0) return null;

  return (
    <section
      className="hero-full relative"
      style={style}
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
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[5%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:gap-0 md:px-0"
      >
        {track.map((s, i) => {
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
              className="w-[90%] shrink-0 snap-center md:w-full"
            >
              <SmartLink
                href={s.linkUrl}
                className={`hero-slide relative block w-full overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,.10)] md:shadow-none ${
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
                    <div className={`hero-slide-body relative z-10 flex h-full w-full flex-col justify-end ${justify}`}>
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
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 gap-1.5">
          {visible.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${i + 1}`}
              aria-current={i === active}
              onClick={() => goTo(i)}
              className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                i === active ? 'w-5 bg-white' : 'w-1.5 bg-white/60'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
