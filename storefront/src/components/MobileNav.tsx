'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { useCart } from '@/lib/cart';
import { useCompare } from '@/lib/compare';
import { useFavorites } from '@/lib/favorites';
import { formatNumber } from '@/lib/format';
import { useUi } from '@/lib/ui';
import { CartIcon, CompareIcon, GridIcon, HeartIcon, HomeIcon } from './icons';

/**
 * Phone-only bottom menu (fixed to the bottom of the screen): home, categories, cart, favorites and compare.
 * Favorites and compare are hidden from the phone header, and these two are the pages a finger wants fastest.
 * Search and the account stay in the header, which keeps them one tap away on every screen.
 */
export default function MobileNav() {
  const t = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const cartCount = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const favCount = useFavorites((s) => s.ids.length);
  const compareCount = useCompare((s) => s.ids.length);
  const cartOpen = useUi((s) => s.cartOpen);
  const setCartOpen = useUi((s) => s.setCartOpen);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const base =
    'relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors';
  const tab = (active: boolean) => `${base} ${active ? 'text-brand-700' : 'text-slate-500 hover:text-brand-700'}`;

  const homeActive = pathname === '/';
  const shopActive = pathname.startsWith('/products');
  const favActive = pathname.startsWith('/favorites');
  const compareActive = pathname.startsWith('/compare');

  const badge = (n: number) =>
    mounted && n > 0 ? (
      <span className="absolute -end-2 -top-1.5 grid min-w-[1.05rem] animate-bump place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-slate-900">
        {formatNumber(n, locale)}
      </span>
    ) : null;

  return (
    <nav
      className="site-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      aria-label={t('menu')}
    >
      <ul className="mx-auto grid h-[3.75rem] max-w-lg grid-cols-5">
        <li>
          <Link href="/" className={tab(homeActive)} aria-current={homeActive ? 'page' : undefined}>
            <HomeIcon className="h-5 w-5" />
            {t('home')}
          </Link>
        </li>
        <li>
          <Link href="/products" className={tab(shopActive)} aria-current={shopActive ? 'page' : undefined}>
            <GridIcon className="h-5 w-5" />
            {t('categories')}
          </Link>
        </li>
        <li>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className={tab(cartOpen)}
            aria-label={t('cart')}
          >
            <span className="relative">
              <CartIcon className="h-5 w-5" />
              {badge(cartCount)}
            </span>
            {t('cart')}
          </button>
        </li>
        <li>
          <Link href="/favorites" className={tab(favActive)} aria-current={favActive ? 'page' : undefined}>
            <span className="relative">
              <HeartIcon className="h-5 w-5" />
              {badge(favCount)}
            </span>
            {t('favorites')}
          </Link>
        </li>
        <li>
          <Link href="/compare" className={tab(compareActive)} aria-current={compareActive ? 'page' : undefined}>
            <span className="relative">
              <CompareIcon className="h-5 w-5" />
              {badge(compareCount)}
            </span>
            {t('compare')}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
