'use client';

import { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronIcon } from './icons';

/**
 * Horizontal, swipeable row of category tiles. Phones scroll by touch; on larger screens round arrows appear at the
 * edges when there is more to see. Works in RTL and LTR (scroll offsets are measured as absolute values).
 */
export default function CategoryCarousel({ children, listStyle }: { children: ReactNode; listStyle?: CSSProperties }) {
  const t = useTranslations('common');
  const list = useRef<HTMLUListElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const measure = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const x = Math.abs(el.scrollLeft);
    setCanPrev(x > 4);
    setCanNext(x + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    measure();
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  function scroll(step: 1 | -1) {
    const el = list.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.scrollBy({ left: (rtl ? -1 : 1) * step * el.clientWidth * 0.8, behavior: 'smooth' });
  }

  // Both arrows sit on the left and right edge, vertically centred on the row, and stay visible so the
  // direction of the row is always obvious. The one with nothing left to scroll is dimmed instead of removed.
  const arrow =
    'absolute top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-700 shadow-[0_1px_3px_rgba(15,23,42,.18)] ring-1 ring-slate-900/10 transition hover:text-brand-700 disabled:cursor-default disabled:opacity-30 sm:h-7 sm:w-7';

  return (
    <div className="relative">
      <ul
        ref={list}
        onScroll={measure}
        style={listStyle}
        className="-mx-1 flex snap-x snap-proximity gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
      <button
        type="button"
        onClick={() => scroll(-1)}
        aria-label={t('previous')}
        disabled={!canPrev}
        className={`${arrow} start-0`}
      >
        <ChevronIcon className="h-3.5 w-3.5 ltr:rotate-180" />
      </button>
      <button
        type="button"
        onClick={() => scroll(1)}
        aria-label={t('next')}
        disabled={!canNext}
        className={`${arrow} end-0`}
      >
        <ChevronIcon className="h-3.5 w-3.5 rtl:rotate-180" />
      </button>
    </div>
  );
}
