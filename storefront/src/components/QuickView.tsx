'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useUi } from '@/lib/ui';
import AddToCart from './AddToCart';
import Price from './Price';
import ProductImage from './ProductImage';
import { CloseIcon } from './icons';

/**
 * Quick view: a product card opens here instead of jumping to the product page. The shopper can order
 * right away with the same stepper as the cards, or follow "View details" to the full product page.
 */
export default function QuickView() {
  const t = useTranslations('products');
  const tc = useTranslations('common');
  const product = useUi((s) => s.quickView);
  const setQuickView = useUi((s) => s.setQuickView);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setQuickView(null);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // no background scrolling while the modal is open
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [product, setQuickView]);

  if (!product) return null;

  const name = product.name ?? product.sku;
  const href = `/products/${encodeURIComponent(product.slug ?? '')}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50" onClick={() => setQuickView(null)} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={name}
        className="relative z-10 w-full max-w-md rounded-t-2xl bg-white p-4 shadow-[0_16px_40px_-12px_rgba(15,23,42,.5)] sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={() => setQuickView(null)}
          aria-label={tc('close')}
          className="absolute end-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-slate-500 shadow-sm hover:bg-slate-100 hover:text-slate-700"
        >
          <CloseIcon className="h-5 w-5" />
        </button>

        <div className="flex gap-3">
          <ProductImage src={product.image} alt={name} className="h-24 w-24 shrink-0 rounded-xl bg-slate-100" />
          <div className="min-w-0 flex-1 pe-8">
            <h2 className="line-clamp-2 text-sm font-semibold leading-6 text-slate-800">{name}</h2>
            <div className="mt-1.5">
              <Price price={product.price} salePrice={product.salePrice} />
            </div>
            <p className={`mt-1 text-xs font-semibold ${product.stock > 0 ? 'text-brand-700' : 'text-sale'}`}>
              {product.stock > 0 ? tc('inStock') : tc('outOfStock')}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <AddToCart
            productId={product.id}
            slug={product.slug ?? ''}
            name={name}
            price={product.salePrice ?? product.price}
            image={product.image}
            stock={product.stock}
          />
          <Link
            href={href}
            onClick={() => setQuickView(null)}
            className="btn-outline w-full text-sm"
            prefetch={false}
          >
            {t('viewDetails')}
          </Link>
        </div>
      </div>
    </div>
  );
}
