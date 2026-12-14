'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Product page gallery: the big picture zooms in where the mouse (or the finger) is, and the small
 * pictures below switch the big one. A tap on a phone toggles the zoom, and a drag pans it.
 */
export default function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const t = useTranslations('products');
  const list = images.length > 0 ? images : [null];
  const [active, setActive] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin({
      x: Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)),
    });
  };

  const src = list[active] ?? null;

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-square w-full select-none overflow-hidden rounded-2xl bg-slate-100"
        style={{ touchAction: zoomed ? 'none' : undefined, cursor: zoomed ? 'zoom-out' : 'zoom-in' }}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return;
          pick(e);
          setZoomed(true);
        }}
        onPointerMove={(e) => {
          if (zoomed) pick(e);
        }}
        onPointerLeave={() => setZoomed(false)}
        onPointerDown={(e) => {
          // A finger has no hover: one tap zooms in, the next tap zooms out.
          if (e.pointerType === 'mouse') return;
          pick(e);
          setZoomed((z) => !z);
        }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name}
            draggable={false}
            className="h-full w-full object-cover transition-transform duration-150"
            style={{ transform: `scale(${zoomed ? 2.2 : 1})`, transformOrigin: `${origin.x}% ${origin.y}%` }}
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-slate-100 text-slate-300" aria-label={name}>
            <svg viewBox="0 0 24 24" className="h-1/3 w-1/3" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="9" cy="10" r="1.5" />
              <path d="M21 16l-5-5-8 8" />
            </svg>
          </div>
        )}
        <span className="pointer-events-none absolute bottom-2 end-2 rounded-full bg-black/55 px-2 py-1 text-[11px] text-white">
          {t('zoom')}
        </span>
      </div>

      {list.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {list.slice(0, 10).map((s, i) => (
            <button
              key={`${s ?? 'none'}-${i}`}
              type="button"
              onClick={() => {
                setActive(i);
                setZoomed(false);
              }}
              aria-pressed={i === active}
              aria-label={`${name} ${i + 1}`}
              className={`overflow-hidden rounded-lg bg-slate-100 ring-2 transition ${
                i === active ? 'ring-brand-600' : 'ring-transparent hover:ring-slate-300'
              }`}
            >
              {s ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              ) : (
                <span className="block aspect-square w-full bg-slate-100" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
