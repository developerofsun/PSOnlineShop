'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { ProductListItem } from '@/lib/types';
import { useUi } from '@/lib/ui';
import AddToCart from './AddToCart';
import Price from './Price';
import ProductImage from './ProductImage';
import { CompareButton, FavButton } from './ProductToggles';

/**
 * Borderless product tile: the picture sits on a soft well, everything else is just text on the page.
 * The picture opens the quick-view modal, so the shopper can order without leaving the list. The name is a
 * real link to the product page: search engines and middle-click still reach the page.
 */
export default function ProductCard({ product }: { product: ProductListItem }) {
  const t = useTranslations('products');
  const name = product.name ?? product.sku;
  const href = `/products/${encodeURIComponent(product.slug ?? '')}`;
  const setQuickView = useUi((s) => s.setQuickView);

  return (
    <div
      className="group relative flex flex-col rounded-xl border border-slate-200/80 bg-white p-2.5 transition-shadow hover:shadow-[0_12px_30px_-18px_rgba(15,23,42,.45)]"
      style={{ backgroundColor: 'var(--card-bg, #ffffff)', color: 'var(--card-fg, #2f2d28)' }}
    >
      <div className="absolute end-2 top-2 z-10 flex flex-col gap-1.5">
        <FavButton productId={product.id} />
        <CompareButton productId={product.id} />
      </div>

      <button
        type="button"
        onClick={() => setQuickView(product)}
        className="block w-full text-start"
        aria-label={`${t('quickView')}: ${name}`}
      >
        <ProductImage src={product.image} alt={name} className="aspect-square w-full rounded-xl transition-opacity group-hover:opacity-90" />
      </button>
      <h3 className="mt-2.5 line-clamp-2 min-h-[2.8rem] text-sm leading-[1.4rem] text-[color:var(--card-fg,#2f2d28)]">
        <Link href={href} className="hover:text-brand-700 group-hover:text-brand-700">
          {name}
        </Link>
      </h3>

      <div className="mt-auto space-y-2.5 pt-2">
        <div className="min-h-[2.75rem]">
          <Price price={product.price} salePrice={product.salePrice} />
        </div>
        <AddToCart
          size="compact"
          productId={product.id}
          slug={product.slug ?? ''}
          name={name}
          price={product.salePrice ?? product.price}
          image={product.image}
          stock={product.stock}
        />
      </div>
    </div>
  );
}
