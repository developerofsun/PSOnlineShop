'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { BoltIcon } from './icons';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** The next occurrence of a time of day: today, or tomorrow when it has already passed. */
function nextAt(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return Number.NaN;
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * Daily countdown for a products block: "these deals end at 23:59 every night".
 * The admin only picks a time of day (admin → page block → timer), so there is no date to keep up to date and the
 * section never shows a stale, expired timer; after the deadline the countdown rolls over to tomorrow on its own.
 */
export default function DealsCountdown({
  dailyAt,
  background,
  foreground,
  title,
  sub,
}: {
  dailyAt?: string | null;
  /** Hex colours chosen in the admin; missing keeps the green gradient and white text. */
  background?: string | null;
  foreground?: string | null;
  /** Texts chosen in the admin; missing keeps the site translations. */
  title?: string | null;
  sub?: string | null;
}) {
  const t = useTranslations('home.timer');
  const fa = useLocale() === 'fa';
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!dailyAt) return;
    const tick = () => {
      const end = nextAt(dailyAt);
      setLeft(Number.isFinite(end) ? Math.max(0, end - Date.now()) : null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [dailyAt]);

  if (!dailyAt) return null;

  const total = Math.floor((left ?? 0) / 1000);
  const num = (n: number) => {
    const s = String(n).padStart(2, '0');
    return fa ? s.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]) : s;
  };
  const units = [
    { value: Math.floor(total / 86400), label: t('days') },
    { value: Math.floor((total % 86400) / 3600), label: t('hours') },
    { value: Math.floor((total % 3600) / 60), label: t('minutes') },
    { value: total % 60, label: t('seconds') },
  ];

  const fg = foreground ? { color: foreground } : undefined;

  // The title and the four timer boxes always stay on one row, also on small phones: the title gets the
  // remaining width and is cut with an ellipsis, and the boxes shrink step by step on narrow screens.
  return (
    <div
      role="timer"
      aria-label={title || t('title')}
      className="mb-4 flex w-full flex-nowrap items-center justify-between gap-1.5 overflow-hidden rounded-xl bg-gradient-to-l from-brand-900 to-brand-700 px-2 py-2 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3"
      style={background ? { background } : undefined}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-500 text-slate-900 sm:grid sm:h-10 sm:w-10">
          <BoltIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate whitespace-nowrap font-display text-xs leading-5 text-white sm:text-[15px] sm:leading-6" style={fg}>
            {title || t('title')}
          </p>
          <p className="hidden truncate whitespace-nowrap text-[11px] leading-4 text-white/70 sm:block" style={fg}>{sub || t('sub')}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-nowrap items-center gap-0.5 sm:gap-1" dir="ltr">
        {units.map((u, i) => (
          <div key={u.label} className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            {i > 0 && <span className="pb-3 text-sm font-bold text-white/25 sm:pb-4 sm:text-lg" style={fg}>:</span>}
            <div className="min-w-[2.1rem] rounded-md bg-white/10 px-1 py-0.5 text-center ring-1 ring-inset ring-white/15 sm:min-w-[3.2rem] sm:rounded-xl sm:px-2 sm:py-1">
              <span className="block font-display text-sm leading-5 tabular-nums text-white sm:text-xl sm:leading-7" style={fg}>
                {left === null ? '--' : num(u.value)}
              </span>
              <span className="block truncate text-[8px] leading-3 text-white/70 sm:text-[10px] sm:leading-4" style={fg}>{u.label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
