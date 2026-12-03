'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useCart } from '@/lib/cart';
import { formatNumber } from '@/lib/format';
import { useUi } from '@/lib/ui';
import { CartIcon, MinusIcon } from './icons';

/**
 * Mobile-only bar pinned above the bottom menu while the cart has items: the count, the total and a way
 * to open the cart. It is kept small and can be folded into one round button, so it stays out of the way
 * while someone is browsing the page.
 */
export default function CartBar() {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const locale = useLocale();
  const items = useCart((s) => s.items);
  const open = useUi((s) => s.cartOpen);
  const setOpen = useUi((s) => s.setCartOpen);
  const [mounted, setMounted] = useState(false);
  const [folded, setFolded] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || items.length === 0 || open) return null;
  const count = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((n, i) => n + i.price * i.qty, 0);
  const label = `${t('viewCart')} (${formatNumber(count, locale)})`;

  // Folded: a single round button, still one tap away from the cart, so nothing sits on the page.
  if (folded) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="site-cart-bar fixed end-3 z-50 relative grid h-11 w-11 place-items-center rounded-full bg-brand-700 text-white shadow-[0_8px_20px_-6px_rgba(13,51,34,.5)] md:hidden"
        aria-label={label}
        title={label}
      >
        <CartIcon className="h-5 w-5" />
        <span className="absolute -end-1 -top-1 grid min-w-[1.05rem] animate-bump place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-slate-900">
          {formatNumber(count, locale)}
        </span>
      </button>
    );
  }

  return (
    <div className="site-cart-bar fixed inset-x-3 z-50 flex items-center gap-1 md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg bg-brand-700 px-3 py-2 text-sm text-white shadow-[0_8px_20px_-6px_rgba(13,51,34,.5)]"
      >
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          <CartIcon className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-[13px] font-bold">
          {formatNumber(total, locale)} {tc('currency')}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setFolded(true)}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-700 text-white/85 shadow-[0_8px_20px_-6px_rgba(13,51,34,.5)] transition-colors hover:text-white"
        aria-label={t('minimize')}
        title={t('minimize')}
      >
        <MinusIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
