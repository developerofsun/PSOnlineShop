'use client';

import { useEffect, useState } from 'react';
import { usePathname } from '@/i18n/navigation';

const hex = (v: string, fallback: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback);

/**
 * Full-page loader chosen in the admin (Settings → Page loader): its text and colours, and whether it
 * shows on the main page only ("home") or on every page ("all"). It covers the page for a moment and
 * then gets out of the way; it never keeps a click blocked after that.
 */
export default function SiteLoader({
  scope,
  text,
  background,
  color,
  accent,
}: {
  scope: 'home' | 'all';
  text: string;
  background: string;
  color: string;
  accent: string;
}) {
  const pathname = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    // The locale is already stripped from pathname: the main page is "/".
    if (scope === 'home' && pathname !== '/') return;
    setShow(true);
    let done = false;
    const hide = () => {
      if (done) return;
      done = true;
      setShow(false);
    };
    // A short floor so it never just flashes, and a cap so a slow page cannot keep it on screen.
    const floor = window.setTimeout(hide, 600);
    const cap = window.setTimeout(hide, 4000);
    if (document.readyState === 'complete') window.setTimeout(hide, 250);
    else window.addEventListener('load', hide, { once: true });
    return () => {
      window.clearTimeout(floor);
      window.clearTimeout(cap);
      window.removeEventListener('load', hide);
    };
  }, [pathname, scope]);

  if (!show) return null;

  const bg = hex(background, '#ffffff');
  const ink = hex(color, '#134f21');
  const ring = hex(accent, '#28a745');

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] grid animate-story-in place-items-center"
      style={{ background: bg }}
    >
      <div className="flex flex-col items-center gap-3">
        <span
          className="h-9 w-9 animate-spin rounded-full border-[3px] border-solid"
          style={{ borderColor: ring, borderTopColor: 'transparent' }}
          aria-hidden
        />
        <p className="max-w-[80vw] text-center text-sm font-semibold" style={{ color: ink }}>
          {text}
        </p>
      </div>
    </div>
  );
}
