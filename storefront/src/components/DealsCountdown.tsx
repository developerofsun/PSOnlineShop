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
export default function DealsCountdown({ dailyAt }: { dailyAt?: string | null }) {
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

  return (
    <div
      role="timer"
      aria-label={t('title')}
      className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl bg-gradient-to-l from-brand-900 to-brand-700 px-4 py-3"
    >
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-500 text-slate-900">
          <BoltIcon className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-[15px] leading-6 text-white">{t('title')}</p>
          <p className="text-[11px] leading-4 text-white/70">{t('sub')}</p>
        </div>
      </div>

      <div className="flex items-center gap-1" dir="ltr">
        {units.map((u, i) => (
          <div key={u.label} className="flex items-center gap-1">
            {i > 0 && <span className="pb-4 text-lg font-bold text-white/25">:</span>}
            <div className="min-w-[3.2rem] rounded-xl bg-white/10 px-2 py-1 text-center ring-1 ring-inset ring-white/15">
              <span className="block font-display text-xl leading-7 tabular-nums text-white">
                {left === null ? '--' : num(u.value)}
              </span>
              <span className="block text-[10px] leading-4 text-white/70">{u.label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
