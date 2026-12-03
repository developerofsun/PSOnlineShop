'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { formatNumber } from '@/lib/format';
import { useUi } from '@/lib/ui';
import { CartIcon, GridIcon, HeadsetIcon, HomeIcon, UserIcon } from './icons';

/**
 * Phone-only bottom menu, floating above the page: home, categories, cart and account in a rounded
 * dock, with the support shortcut beside it. Search, favorites and compare stay in the header.
 * The floating mini-cart bar and the assistant sit above the dock (see globals.css).
 */
export default function MobileNav({ support = false }: { support?: boolean }) {
  const t = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const cartCount = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const cartOpen = useUi((s) => s.cartOpen);
  const setCartOpen = useUi((s) => s.setCartOpen);
  const setAssistantOpen = useUi((s) => s.setAssistantOpen);
  const user = useAuth((s) => s.user);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const homeActive = pathname === '/';
  const shopActive = pathname.startsWith('/products');
  const accountActive = pathname.startsWith('/account');
  const accountHref = mounted && user ? '/account' : '/account/login';

  const tab = (active: boolean) =>
    `relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
      active ? 'text-brand-700' : 'text-slate-500 hover:text-brand-700'
    }`;
  const pill = (active: boolean) =>
    `grid h-7 w-10 place-items-center rounded-full transition-colors ${active ? 'bg-brand-50' : ''}`;

  const badge = (n: number) =>
    mounted && n > 0 ? (
      <span className="absolute -end-3 -top-1 grid min-w-[1.05rem] animate-bump place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-slate-900">
        {formatNumber(n, locale)}
      </span>
    ) : null;

  return (
    <div className="site-mobile-dock fixed inset-x-0 bottom-0 z-40 flex items-end justify-center gap-2 px-3 md:hidden">
      <nav
        className="w-full max-w-[17.5rem] rounded-2xl border border-slate-200 bg-white/95 shadow-[0_12px_30px_-16px_rgba(15,23,42,.45)] backdrop-blur"
        aria-label={t('menu')}
      >
        <ul className="grid grid-cols-4">
          <li>
            <Link href="/" className={tab(homeActive)} aria-current={homeActive ? 'page' : undefined}>
              <span className={pill(homeActive)}>
                <HomeIcon className="h-5 w-5" />
              </span>
              {t('home')}
            </Link>
          </li>
          <li>
            <Link href="/products" className={tab(shopActive)} aria-current={shopActive ? 'page' : undefined}>
              <span className={pill(shopActive)}>
                <GridIcon className="h-5 w-5" />
              </span>
              {t('categories')}
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={tab(cartOpen)}
              aria-label={t('cart')}
              aria-expanded={cartOpen}
            >
              <span className={pill(cartOpen)}>
                <CartIcon className="h-5 w-5" />
                {badge(cartCount)}
              </span>
              {t('cart')}
            </button>
          </li>
          <li>
            <Link href={accountHref} className={tab(accountActive)} aria-current={accountActive ? 'page' : undefined}>
              <span className={pill(accountActive)}>
                <UserIcon className="h-5 w-5" />
              </span>
              {t('account')}
            </Link>
          </li>
        </ul>
      </nav>
      {support && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          className="grid h-[3.5rem] w-[3.5rem] shrink-0 place-items-center rounded-2xl bg-brand-700 text-white shadow-[0_12px_30px_-16px_rgba(19,79,33,.8)] transition-colors hover:bg-brand-800"
          aria-label={t('support')}
          title={t('support')}
        >
          <HeadsetIcon className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
