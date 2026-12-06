'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

type InstallEvent = Event & { prompt: () => Promise<void> };

/**
 * Registers the service worker (production only) and shows an "install app" button when available.
 * The button floats above the phone bottom menu (never on top of its home cell) and sits in the corner on desktop.
 */
export default function PwaRegister() {
  const t = useTranslations('common');
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!installEvent) return null;
  return (
    <button
      type="button"
      className="btn fixed bottom-[4.5rem] start-3 z-30 gap-1.5 rounded-full px-3.5 py-2 text-xs shadow-lg md:bottom-6 md:start-6 md:text-sm"
      onClick={async () => {
        await installEvent.prompt();
        setInstallEvent(null);
      }}
    >
      {t('install')}
    </button>
  );
}
