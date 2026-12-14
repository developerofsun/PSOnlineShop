'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { formatDate, formatNumber } from '@/lib/format';
import type { ProductReviews as Data } from '@/lib/types';

/** Score words used instead of stars. */
const scoreKey = (n: number) => (n >= 5 ? 'rating5' : n === 4 ? 'rating4' : n === 3 ? 'rating3' : n === 2 ? 'rating2' : 'rating1');

/** A score as a word and a filled bar. No stars anywhere: the number is the score out of five. */
function Score({ value, className = '' }: { value: number; className?: string }) {
  const t = useTranslations('products');
  const locale = useLocale();
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="font-bold text-slate-900">{formatNumber(value, locale)}</span>
      <span className="text-xs text-slate-500">
        {t('reviewsOf5')} · {t(scoreKey(Math.round(value)))}
      </span>
    </span>
  );
}

export default function ProductReviews({ slug, data }: { slug: string; data: Data }) {
  const t = useTranslations('products');
  const locale = useLocale();
  const [reviews] = useState(data);
  const [author, setAuthor] = useState('');
  const [phone, setPhone] = useState('');
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The whole section disappears when the shop turned reviews off.
  if (!reviews.enabled) return null;

  const average = reviews.average ?? 0;
  const maxCount = Math.max(1, ...reviews.distribution);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/backend/api/catalog/products/${encodeURIComponent(slug)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, phone: phone || null, rating, body }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? t('reviewError'));
      }
      setSent(true);
      setAuthor('');
      setPhone('');
      setBody('');
      setRating(5);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('reviewError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-12 border-t border-slate-200 pt-8">
      <h2 className="font-display text-xl text-slate-900">{t('reviewsTitle')}</h2>

      {reviews.count === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{t('reviewsNone')}</p>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-start">
          <div className="rounded-xl bg-brand-50 p-4">
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-bold text-brand-700">{formatNumber(average, locale)}</span>
              <span className="text-sm text-brand-700">{t('reviewsOf5')}</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white" role="img" aria-label={`${average} / 5`}>
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${(average / 5) * 100}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-600">{t('reviewsCount', { count: reviews.count })}</p>

            {/* How many reviews gave each score: a bar per score, from 5 down to 1. */}
            <ul className="mt-3 space-y-1.5">
              {[5, 4, 3, 2, 1].map((score, i) => {
                const count = reviews.distribution[score - 1] ?? 0;
                return (
                  <li key={score} className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="w-3 text-slate-700">{formatNumber(score, locale)}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white">
                      <span
                        className={`block h-full rounded-full ${i === 0 ? 'bg-brand-600' : 'bg-brand-400'}`}
                        style={{ width: `${(count / maxCount) * 100}%` }}
                      />
                    </span>
                    <span className="w-6 text-end tabular-nums">{formatNumber(count, locale)}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <ul className="space-y-3">
            {reviews.items.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">{r.author}</span>
                  <span className="text-xs text-slate-400">{formatDate(r.createdAt, locale)}</span>
                </div>
                <Score value={r.rating} className="mt-1 text-sm" />
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{r.body}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={submit} className="mt-6 rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-800">{t('reviewWrite')}</h3>

        <fieldset className="mt-3">
          <legend className="mb-2 text-xs text-slate-500">{t('reviewRating')}</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                aria-pressed={rating === n}
                className={`rounded-full border px-3 py-1.5 text-xs transition ${
                  rating === n
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-brand-400'
                }`}
              >
                {t(scoreKey(n))}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-500">
            {t('reviewName')}
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              required
              minLength={2}
              maxLength={60}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </label>
          <label className="block text-xs text-slate-500">
            {t('reviewPhone')}
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              dir="ltr"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
            <span className="mt-1 block text-[11px] text-slate-400">{t('reviewPhoneHint')}</span>
          </label>
        </div>

        <label className="mt-3 block text-xs text-slate-500">
          {t('reviewBody')}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            minLength={5}
            maxLength={1000}
            rows={4}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
          />
        </label>

        {sent && <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-800">{t('reviewSent')}</p>}
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {t('reviewSubmit')}
        </button>
      </form>
    </section>
  );
}
