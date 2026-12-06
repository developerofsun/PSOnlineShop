'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import type { StoryGroup } from '@/lib/types';
import { CloseIcon } from './icons';
import SmartLink from './SmartLink';

const SEEN_KEY = 'onshop-stories-seen';
const FLAT = ['bg-brand-600', 'bg-accent-500', 'bg-brand-800', 'bg-slate-700'];
/** A group counts as new again when its number of items changes. */
const sig = (g: StoryGroup) => `${g.id}:${g.items.length}`;
/** Below this a press is a tap, above it a "hold to pause" (ms). */
const TAP_MS = 350;

function readSeen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

const Arrow = ({ dir, className = '' }: { dir: 'prev' | 'next'; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={`${className} ${dir === 'prev' ? 'rtl:rotate-180' : 'ltr:rotate-180'}`}
  >
    <path d={dir === 'prev' ? 'M15 18l-6-6 6-6' : 'M15 18l-6-6 6-6'} />
  </svg>
);

/** Instagram-style story circles. Tap one to open the full-screen viewer. Managed in the admin (Content → Stories). */
export default function StoriesBar({ groups }: { groups: StoryGroup[] }) {
  const t = useTranslations('stories');
  const [open, setOpen] = useState<number | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => setSeen(readSeen()), []);

  const markSeen = useCallback((g: StoryGroup) => {
    setSeen((prev) => {
      if (prev.includes(sig(g))) return prev;
      const next = [...prev, sig(g)].slice(-100);
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
        /* storage blocked: the ring just stays highlighted */
      }
      return next;
    });
  }, []);

  if (groups.length === 0) return null;

  return (
    <>
      <section aria-label={t('title')} className="py-1">
        <ul className="stories-track">
          {groups.map((g, i) => {
            const isSeen = seen.includes(sig(g));
            return (
              <li key={g.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  className="group flex w-[62px] flex-col items-center gap-1 sm:w-[70px]"
                >
                  <span
                    className={`grid h-[54px] w-[54px] place-items-center rounded-full p-[2px] transition-opacity group-hover:opacity-90 sm:h-[62px] sm:w-[62px] ${
                      isSeen ? 'stories-ring-seen' : 'stories-ring'
                    }`}
                  >
                    <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-2 border-white bg-white">
                      {g.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={g.coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
                      ) : (
                        <span
                          className={`grid h-full w-full place-items-center font-display text-xl text-white ${FLAT[i % FLAT.length]}`}
                          aria-hidden
                        >
                          {(g.title ?? '?').trim().charAt(0)}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="line-clamp-1 w-full text-center text-[10px] text-slate-700 sm:text-[11px]">{g.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {open !== null && <StoryViewer groups={groups} start={open} onSeen={markSeen} onClose={() => setOpen(null)} />}
    </>
  );
}

function StoryViewer({
  groups,
  start,
  onSeen,
  onClose,
}: {
  groups: StoryGroup[];
  start: number;
  onSeen: (g: StoryGroup) => void;
  onClose: () => void;
}) {
  const t = useTranslations('stories');
  const [gi, setGi] = useState(start);
  const [ii, setIi] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const elapsed = useRef(0);
  const downAt = useRef(0);

  const group = groups[Math.min(gi, groups.length - 1)];
  const item = group?.items[Math.min(ii, group.items.length - 1)];
  const duration = Math.min(15, Math.max(3, item?.durationSec ?? 5)) * 1000;

  const next = useCallback(() => {
    elapsed.current = 0;
    setProgress(0);
    setLoaded(false);
    if (!group) return onClose();
    if (ii < group.items.length - 1) return setIi(ii + 1);
    onSeen(group);
    if (gi < groups.length - 1) {
      setGi(gi + 1);
      setIi(0);
      return;
    }
    onClose();
  }, [ii, gi, group, groups.length, onSeen, onClose]);

  const prev = useCallback(() => {
    elapsed.current = 0;
    setProgress(0);
    setLoaded(false);
    if (ii > 0) return setIi(ii - 1);
    if (gi > 0) {
      setGi(gi - 1);
      setIi(0);
    }
  }, [ii, gi]);

  // Each slide starts with an empty clock.
  useEffect(() => {
    elapsed.current = 0;
    setProgress(0);
    setLoaded(false);
  }, [gi, ii]);

  // One clock for the current slide; it stops while a finger is holding the story.
  useEffect(() => {
    if (paused) return;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      elapsed.current += now - last;
      last = now;
      const p = Math.min(1, elapsed.current / duration);
      setProgress(p);
      if (p >= 1) {
        next();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [paused, duration, next, gi, ii]);

  // Portrait and landscape both fit: the story box uses the visible part of the screen.
  useEffect(() => {
    const body = document.body;
    const html = document.documentElement;
    const prevBody = body.style.overflow;
    const prevHtml = html.style.overflow;
    const prevPad = body.style.paddingRight;
    // Hiding the scrollbar must not shift the page under the viewer (desktop only: phones have none).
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

  // Keyboard: Escape closes, arrows move, space pauses.
  useEffect(() => {
    const rtl = document.documentElement.dir === 'rtl';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (e.key === 'ArrowRight') (rtl ? prev : next)();
      else if (e.key === 'ArrowLeft') (rtl ? next : prev)();
      else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onClose]);

  // Load the next picture in the background so advancing never shows an empty box.
  const following = group
    ? ii < group.items.length - 1
      ? group.items[ii + 1]
      : groups[gi + 1]?.items[0]
    : null;
  const followingUrl = following?.imageUrl;
  useEffect(() => {
    if (!followingUrl) return;
    const img = new Image();
    img.src = followingUrl;
  }, [followingUrl]);

  if (!group || !item) return null;

  /**
   * Press-and-hold pauses; a quick tap goes back or forward. The pointer is captured on press, so a
   * finger that slides a little still pauses the same story instead of selecting text or dragging the
   * picture, which is what made the viewer jump around.
   */
  const press = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      downAt.current = Date.now();
      setPaused(true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      setPaused(false);
    },
    onPointerCancel: () => setPaused(false),
    onClick: () => {
      if (Date.now() - downAt.current < TAP_MS) fn();
    },
  });

  return createPortal(
    <div
      className="story-viewer fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/95 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={group.title ?? t('title')}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="story-card relative h-[100dvh] w-full select-none overflow-hidden bg-slate-900 sm:h-[min(88vh,780px)] sm:max-w-[430px] sm:rounded-2xl sm:shadow-2xl"
        style={{ touchAction: 'none' }}
      >
        {/* picture behind, kept from dragging or opening its own menu on a long press */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={item.imageUrl}
              src={item.imageUrl}
              alt=""
              draggable={false}
              onLoad={() => setLoaded(true)}
              className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : (
            <div className={`h-full w-full ${FLAT[(gi + ii) % FLAT.length]}`} />
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" aria-hidden />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />

        {/* progress */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden>
          {group.items.map((_, i) => (
            <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${i < ii ? 100 : i === ii ? progress * 100 : 0}%` }}
              />
            </div>
          ))}
        </div>

        {/* who and which slide */}
        <div className="absolute inset-x-3 top-6 z-20 flex items-center gap-2 text-white">
          <span className="min-w-0 flex-1 truncate text-sm font-bold drop-shadow">{group.title}</span>
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] tabular-nums text-white/90">
            {ii + 1}/{group.items.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/25 transition-colors hover:bg-black/40"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* tap zones: start third = back, the rest = forward (mirrors automatically in RTL) */}
        <button type="button" aria-label={t('prev')} className="story-zone start-0 w-1/3 sm:hidden" {...press(prev)} />
        <button type="button" aria-label={t('next')} className="story-zone end-0 w-2/3 sm:hidden" {...press(next)} />

        {/* desktop arrows */}
        <button type="button" aria-label={t('prev')} className="story-arrow start-3 hidden sm:grid" {...press(prev)}>
          <Arrow dir="prev" className="h-5 w-5" />
        </button>
        <button type="button" aria-label={t('next')} className="story-arrow end-3 hidden sm:grid" {...press(next)}>
          <Arrow dir="next" className="h-5 w-5" />
        </button>

        {/* hold indicator, so a long press is visibly doing something */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-20 flex justify-center transition-opacity duration-150 ${
            paused ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden
        >
          <span className="rounded-full bg-black/45 px-3 py-1 text-[11px] font-semibold text-white">
            {t('paused')}
          </span>
        </div>

        {/* caption + link */}
        {(item.caption || item.linkUrl) && (
          <div className="absolute inset-x-0 bottom-0 z-20 space-y-3 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white">
            {item.caption && (
              <p className="whitespace-pre-line text-lg font-extrabold leading-7 drop-shadow">{item.caption}</p>
            )}
            {item.linkUrl && (
              <SmartLink
                href={item.linkUrl}
                className="inline-block rounded-lg bg-white px-5 py-2 text-sm font-bold text-brand-800 shadow"
              >
                {t('open')}
              </SmartLink>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
