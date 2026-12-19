'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { formatNumber } from '@/lib/format';
import { useUi } from '@/lib/ui';
import { DEFAULT_BOTTOM_ITEMS, type BottomMenuConfig, type BottomMenuKey } from '@/lib/bottomMenu';
import { CartIcon, GridIcon, HeadsetIcon, HeartIcon, HomeIcon, SearchIcon, UserIcon } from './icons';

/**
 * Phone-only bottom menu, floating above the page. The admin decides which tabs appear, their order and their
 * labels (Content → bottom menu). The cells share one width and one height, and a long label is cut with an
 * ellipsis instead of stretching its cell. The floating mini-cart bar and the assistant sit above the dock.
 */
export default function MobileNav({ support = false, config }: { support?: boolean; config?: BottomMenuConfig | null }) {
  const t = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const cartCount = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  const cartOpen = useUi((s) => s.cartOpen);
  const setCartOpen = useUi((s) => s.setCartOpen);
  const setSearchOpen = useUi((s) => s.setSearchOpen);
  const setAssistantOpen = useUi((s) => s.setAssistantOpen);
  const user = useAuth((s) => s.user);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const items = config ? config.items : DEFAULT_BOTTOM_ITEMS;
  const showSupport = config ? config.support && support : support;
  if (!mounted && items.length === 0) return null;

  const homeActive = pathname === '/';
  const shopActive = pathname.startsWith('/products');
  const accountActive = pathname.startsWith('/account');
  const favoritesActive = pathname.startsWith('/favorites');
  const accountHref = mounted && user ? '/account' : '/account/login';

  const tab = (active: boolean) =>
    `relative flex h-12 min-w-0 flex-col items-center justify-center px-0.5 text-[10px] font-medium leading-4 transition-colors ${
      active
        ? 'text-[color:var(--dock-active,#208a39)]'
        : 'text-[color:var(--dock-fg,#78736a)] hover:text-[color:var(--dock-active,#208a39)]'
    }`;
  const pill = (active: boolean) =>
    `grid h-6 w-9 place-items-center rounded-full transition-colors ${active ? 'bg-brand-50' : ''}`;
  const label = 'max-w-full truncate';

  const badge = (n: number) =>
    mounted && n > 0 ? (
      <span className="absolute -end-3 -top-1 grid min-w-[1.05rem] animate-bump place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-slate-900">
        {formatNumber(n, locale)}
      </span>
    ) : null;

  const text = (key: BottomMenuKey, custom?: string) => {
    if (custom) return custom;
    switch (key) {
      case 'home':
        return t('home');
      case 'shop':
        return t('categories');
      case 'cart':
        return t('cart');
      case 'account':
        return t('account');
      case 'search':
        return t('search');
      case 'favorites':
        return t('favorites');
    }
  };

  const icon = (key: BottomMenuKey, active: boolean) => {
    switch (key) {
      case 'home':
        return <HomeIcon className="h-5 w-5" />;
      case 'shop':
        return <GridIcon className="h-5 w-5" />;
      case 'cart':
        return (
          <>
            <CartIcon className="h-5 w-5" />
            {badge(cartCount)}
          </>
        );
      case 'account':
        return <UserIcon className="h-5 w-5" />;
      case 'search':
        return <SearchIcon className="h-5 w-5" />;
      case 'favorites':
        return <HeartIcon filled={active} className="h-5 w-5" />;
    }
  };

  const cell = (key: BottomMenuKey, active: boolean, name: string) => (
    <>
      <span className={pill(active)}>{icon(key, active)}</span>
      <span className={label}>{name}</span>
    </>
  );

  if (items.length === 0 && !showSupport) return null;

  return (
    <div className="site-mobile-dock fixed inset-x-0 bottom-0 z-40 flex items-end justify-center gap-1.5 px-3 md:hidden">
      {items.length > 0 && (
        <nav
          className="w-full max-w-[20rem] rounded-2xl border border-slate-200 shadow-[0_12px_30px_-16px_rgba(15,23,42,.45)] backdrop-blur"
          style={{ backgroundColor: 'var(--dock-bg, rgba(255,255,255,0.95))' }}
          aria-label={t('menu')}
        >
          <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map((it) => {
              const name = text(it.key, locale === 'fa' ? it.labelFa : it.labelEn || it.labelFa);
              if (it.key === 'cart') {
                return (
                  <li key={it.key} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setCartOpen(true)}
                      className={tab(cartOpen)}
                      aria-label={name}
                      aria-expanded={cartOpen}
                    >
                      {cell('cart', cartOpen, name)}
                    </button>
                  </li>
                );
              }
              if (it.key === 'search') {
                return (
                  <li key={it.key} className="min-w-0">
                    <button type="button" onClick={() => setSearchOpen(true)} className={tab(false)} aria-label={name}>
                      {cell('search', false, name)}
                    </button>
                  </li>
                );
              }
              const href =
                it.key === 'home' ? '/' : it.key === 'shop' ? '/products' : it.key === 'favorites' ? '/favorites' : accountHref;
              const active =
                it.key === 'home' ? homeActive : it.key === 'shop' ? shopActive : it.key === 'favorites' ? favoritesActive : accountActive;
              return (
                <li key={it.key} className="min-w-0">
                  <Link href={href} className={tab(active)} aria-current={active ? 'page' : undefined}>
                    {cell(it.key, active, name)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      {showSupport && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-700 text-white shadow-[0_12px_30px_-16px_rgba(19,79,33,.8)] transition-colors hover:bg-brand-800"
          aria-label={t('support')}
          title={t('support')}
        >
          <HeadsetIcon className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
