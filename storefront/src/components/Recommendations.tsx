'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { apiFetch, useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { useFavorites } from '@/lib/favorites';
import type { RecommendationSection } from '@/lib/types';
import CategoryCarousel from './CategoryCarousel';
import ProductCard from './ProductCard';

/**
 * Personalized rows: "buy again" and "for you" use the customer's order history (when logged in) plus the cart and
 * favorites; "popular" is the fallback for everyone. Nothing leaves your own server.
 */
export default function Recommendations({ limit = 5 }: { limit?: number }) {
  const t = useTranslations('recs');
  const locale = useLocale();
  const cart = useCart((s) => s.items);
  const favs = useFavorites((s) => s.ids);
  const token = useAuth((s) => s.token);
  const [sections, setSections] = useState<RecommendationSection[]>([]);

  const seeds = useMemo(() => [...new Set([...cart.map((i) => i.productId), ...favs])].slice(0, 30).join(','), [cart, favs]);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      apiFetch<RecommendationSection[]>(`/api/recommendations?lang=${locale}&limit=${limit}&seeds=${seeds}`, { signal: ctrl.signal })
        .then(setSections)
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [seeds, locale, limit, token]);

  // Best sellers are a page block now (Pages → products block with sort "popular"), so the row is not repeated here.
  const rows = sections.filter((s) => s.key !== 'popular');
  if (rows.length === 0) return null;

  return (
    <div className="space-y-8">
      {rows.map((s) => (
        <section key={s.key}>
          <div className="section-title mb-4">
            <h2>{t(s.key)}</h2>
          </div>
          {/* Sideways shelf with the same arrows as the product blocks, not a fixed grid. */}
          <CategoryCarousel>
            {s.items.map((p) => (
              <li key={p.id} className="w-[47%] shrink-0 snap-start sm:w-[31%] lg:w-[19%]">
                <ProductCard product={p} />
              </li>
            ))}
          </CategoryCarousel>
        </section>
      ))}
    </div>
  );
}
