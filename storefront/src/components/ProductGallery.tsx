'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { CloseIcon } from './icons';

const MAX_SCALE = 5;
const DOUBLE_TAP_MS = 320;
const DRAG_START_PX = 5;

type View = { scale: number; x: number; y: number };
type Point = { x: number; y: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const Arrow = ({ dir, className = '' }: { dir: 'prev' | 'next'; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={`${className} ${dir === 'prev' ? 'rtl:rotate-180' : ''}`}
  >
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

/**
 * Product page gallery: hover zoom on desktop, and a tap opens the full-screen viewer.
 * In the viewer a phone user zooms with two fingers (pinch), pans with one finger and
 * double-taps to toggle the zoom. Desktop users use the mouse wheel or click.
 */
export default function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const t = useTranslations('products');
  const list = images.length > 0 ? images : [null];
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [viewer, setViewer] = useState(false);

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin({
      x: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100),
      y: clamp(((e.clientY - r.top) / r.height) * 100, 0, 100),
    });
  };

  const src = list[active] ?? null;

  return (
    <div className="space-y-3">
      <div
        role={src ? 'button' : undefined}
        tabIndex={src ? 0 : undefined}
        aria-label={src ? t('zoom') : undefined}
        className="relative aspect-square w-full select-none overflow-hidden rounded-2xl bg-slate-100"
        style={{
          cursor: src ? 'zoom-in' : undefined,
          touchAction: 'manipulation',
          WebkitTouchCallout: 'none',
          WebkitTapHighlightColor: 'transparent',
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse' || !src) return;
          pick(e);
          setHover(true);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' && hover) pick(e);
        }}
        onPointerLeave={() => setHover(false)}
        onClick={() => {
          if (src) setViewer(true);
        }}
        onKeyDown={(e) => {
          if (!src) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setViewer(true);
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name}
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-cover transition-transform duration-150"
            style={{ transform: `scale(${hover ? 2.2 : 1})`, transformOrigin: `${origin.x}% ${origin.y}%` }}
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
                setHover(false);
              }}
              aria-pressed={i === active}
              aria-label={`${name} ${i + 1}`}
              className={`overflow-hidden rounded-lg bg-slate-100 ring-2 transition ${
                i === active ? 'ring-brand-600' : 'ring-transparent hover:ring-slate-300'
              }`}
            >
              {s ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s} alt="" loading="lazy" draggable={false} className="aspect-square w-full select-none object-cover" />
              ) : (
                <span className="block aspect-square w-full bg-slate-100" />
              )}
            </button>
          ))}
        </div>
      )}

      {viewer && src && (
        <ImageViewer images={images} name={name} start={active} onClose={() => setViewer(false)} />
      )}
    </div>
  );
}

function ImageViewer({
  images,
  name,
  start,
  onClose,
}: {
  images: string[];
  name: string;
  start: number;
  onClose: () => void;
}) {
  const t = useTranslations('products');
  const tc = useTranslations('common');
  const [index, setIndex] = useState(clamp(start, 0, Math.max(0, images.length - 1)));
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [gesturing, setGesturing] = useState(false);
  const viewRef = useRef(view);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Active pointers, keyed by pointer id. A third finger is ignored.
  const pointers = useRef<Map<number, Point>>(new Map());
  // Snapshot of the gesture start: pinch distance and midpoint, or drag start point.
  const pinch = useRef<{ dist: number; mid: Point; view: View } | null>(null);
  const drag = useRef<{ id: number; from: Point; view: View; moved: boolean; at: number; type: string } | null>(null);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const suppressTap = useRef(false);

  const src = images[index] ?? null;

  /** Keep the ref in sync with every change, so fast pointer moves never see a stale view. */
  const applyView = useCallback((next: View) => {
    viewRef.current = next;
    setView(next);
  }, []);

  /** Keep the picture inside the stage: no empty gap at the edges while zoomed. */
  const clampView = useCallback((v: View): View => {
    if (v.scale <= 1) return { scale: 1, x: 0, y: 0 };
    const stage = stageRef.current?.getBoundingClientRect();
    const img = imgRef.current;
    if (!stage || !img) return v;
    const maxX = Math.max(0, (img.offsetWidth * v.scale - stage.width) / 2);
    const maxY = Math.max(0, (img.offsetHeight * v.scale - stage.height) / 2);
    return { scale: v.scale, x: clamp(v.x, -maxX, maxX), y: clamp(v.y, -maxY, maxY) };
  }, []);

  /** Screen point -> stage-centred coordinates. */
  const toCenter = (x: number, y: number): Point => {
    const r = stageRef.current?.getBoundingClientRect();
    return r ? { x: x - (r.left + r.width / 2), y: y - (r.top + r.height / 2) } : { x: 0, y: 0 };
  };

  /** Zoom to `scale` while keeping the point under (clientX, clientY) fixed. */
  const zoomAt = useCallback(
    (scale: number, clientX: number, clientY: number) => {
      const r = stageRef.current?.getBoundingClientRect();
      if (!r) return;
      const m = { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) };
      const cur = viewRef.current;
      const s = clamp(scale, 1, MAX_SCALE);
      const k = s / cur.scale;
      applyView(clampView({ scale: s, x: m.x - (m.x - cur.x) * k, y: m.y - (m.y - cur.y) * k }));
    },
    [applyView, clampView],
  );

  const toggleZoom = useCallback(
    (x: number, y: number) => {
      setGesturing(false);
      if (viewRef.current.scale > 1.05) applyView({ scale: 1, x: 0, y: 0 });
      else zoomAt(2.5, x, y);
    },
    [applyView, zoomAt],
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      if (images.length < 2) return;
      setIndex((i) => (i + dir + images.length) % images.length);
      applyView({ scale: 1, x: 0, y: 0 });
      setGesturing(false);
      lastTap.current = { at: 0, x: 0, y: 0 };
    },
    [applyView, images.length],
  );

  const handleTap = (type: string, x: number, y: number) => {
    const r = imgRef.current?.getBoundingClientRect();
    const onImage = !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    if (!onImage) {
      // Tap on the dark area: reset the zoom first, close when not zoomed.
      if (viewRef.current.scale > 1) toggleZoom(x, y);
      else onClose();
      return;
    }
    if (type !== 'touch') {
      // Mouse or pen: one click toggles the zoom.
      toggleZoom(x, y);
      return;
    }
    // Touch: double-tap toggles the zoom around the tapped point.
    const now = Date.now();
    const last = lastTap.current;
    if (now - last.at < DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < 40) {
      lastTap.current = { at: 0, x: 0, y: 0 };
      toggleZoom(x, y);
    } else {
      lastTap.current = { at: now, x, y };
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointers.current.size >= 2) return; // ignore a third finger
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setGesturing(true);

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: toCenter((a.x + b.x) / 2, (a.y + b.y) / 2),
        view: viewRef.current,
      };
      drag.current = null;
      suppressTap.current = true;
      return;
    }

    drag.current = {
      id: e.pointerId,
      from: { x: e.clientX, y: e.clientY },
      view: viewRef.current,
      moved: false,
      at: Date.now(),
      type: e.pointerType,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const p = pinch.current;
    if (pointers.current.size === 2 && p) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const scale = clamp(p.view.scale * (d / p.dist), 1, MAX_SCALE);
      const mid = toCenter((a.x + b.x) / 2, (a.y + b.y) / 2);
      const k = scale / p.view.scale;
      applyView(
        clampView({
          scale,
          x: mid.x - (p.mid.x - p.view.x) * k,
          y: mid.y - (p.mid.y - p.view.y) * k,
        }),
      );
      return;
    }

    const g = drag.current;
    if (!g || g.id !== e.pointerId || pointers.current.size !== 1) return;
    const dx = e.clientX - g.from.x;
    const dy = e.clientY - g.from.y;
    if (!g.moved && Math.hypot(dx, dy) > DRAG_START_PX) g.moved = true;
    if (g.moved && g.view.scale > 1) {
      applyView(clampView({ scale: g.view.scale, x: g.view.x + dx, y: g.view.y + dy }));
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    pointers.current.delete(e.pointerId);

    if (pointers.current.size === 1 && pinch.current) {
      // One finger lifted after a pinch: the other finger pans from here. Never a tap.
      pinch.current = null;
      const [id, p] = [...pointers.current.entries()][0];
      drag.current = { id, from: p, view: viewRef.current, moved: true, at: 0, type: 'touch' };
      return;
    }

    if (pointers.current.size === 0) {
      pinch.current = null;
      const g = drag.current;
      drag.current = null;
      setGesturing(false);
      const tapped = e.type === 'pointerup' && g?.id === e.pointerId && !g.moved && Date.now() - g.at < 350;
      suppressTap.current = false;
      if (tapped && g) handleTap(g.type, e.clientX, e.clientY);
    }
  };

  // Escape closes; the arrow keys switch pictures.
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      const rtl = document.documentElement.dir === 'rtl';
      if (e.key === 'ArrowRight') stepRef.current(rtl ? -1 : 1);
      else if (e.key === 'ArrowLeft') stepRef.current(rtl ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Mouse wheel zooms around the pointer (non-passive, so the page does not scroll).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(viewRef.current.scale * Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // No page scroll behind the viewer.
  useEffect(() => {
    const body = document.body;
    const html = document.documentElement;
    const prevBody = body.style.overflow;
    const prevHtml = html.style.overflow;
    const prevPad = body.style.paddingRight;
    const gap = window.innerWidth - html.clientWidth;
    if (gap > 0) body.style.paddingRight = `${gap}px`;
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    return () => {
      body.style.overflow = prevBody;
      html.style.overflow = prevHtml;
      body.style.paddingRight = prevPad;
    };
  }, []);

  return createPortal(
    <div
      className="image-viewer fixed inset-0 z-[95] bg-slate-950/95"
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={stageRef}
        className="image-viewer-stage relative flex h-full w-full items-center justify-center overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onContextMenu={(e) => e.preventDefault()}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            key={src}
            src={src}
            alt={name}
            draggable={false}
            className="image-viewer-img max-h-full max-w-full object-contain"
            style={{
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
              transition: gesturing ? 'none' : 'transform 180ms ease-out',
            }}
          />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 text-white">
        {images.length > 1 ? (
          <span className="rounded-full bg-black/45 px-2.5 py-1 text-[11px] tabular-nums text-white/90">
            {index + 1}/{images.length}
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={tc('close')}
          className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/65"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label={tc('previous')}
            onClick={() => step(-1)}
            className="absolute start-2 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/65"
          >
            <Arrow dir="prev" className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={tc('next')}
            onClick={() => step(1)}
            className="absolute end-2 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/65"
          >
            <Arrow dir="next" className="h-5 w-5 ltr:rotate-180" />
          </button>
        </>
      )}

      <p className="pointer-events-none absolute inset-x-0 bottom-4 z-20 text-center text-[11px] text-white/75">
        {t('zoomHint')}
      </p>
    </div>,
    document.body,
  );
}
