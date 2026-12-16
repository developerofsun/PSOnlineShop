'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

type InstallEvent = Event & { prompt: () => Promise<void> };

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ios = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios || window.matchMedia('(display-mode: standalone)').matches;
}

/**
 * Registers the service worker (production only), keeps it up to date so an installed app never
 * sticks to an old build, and shows an "install app" button when the browser offers it.
 * The button is hidden when the app already runs installed (standalone), and after appinstalled.
 */
export default function PwaRegister() {
  const t = useTranslations('common');
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    let reg: ServiceWorkerRegistration | null = null;
    let reloaded = false;

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      // updateViaCache: 'none' -> the browser always checks /sw.js for a new version, never uses an old cached copy.
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((r) => {
          reg = r;
          void r.update();
        })
        .catch(() => {});

      // When a new service worker takes over, reload once so the page runs the new build.
      const hadController = !!navigator.serviceWorker.controller;
      const onControllerChange = () => {
        if (!hadController || reloaded) return;
        reloaded = true;
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

      // Check for updates when the app comes back to the foreground (installed apps are rarely fully closed).
      let lastCheck = 0;
      const onVisible = () => {
        if (document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (now - lastCheck < 30 * 60 * 1000) return;
        lastCheck = now;
        void reg?.update();
      };
      document.addEventListener('visibilitychange', onVisible);

      return () => {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }
  }, []);

  useEffect(() => {
    // If the app is already installed, do not offer "install" again.
    const hide = () => setInstallEvent(null);
    if (isStandalone()) hide();

    const onPrompt = (e: Event) => {
      e.preventDefault();
      if (isStandalone()) return;
      setInstallEvent(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', hide);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', hide);
    };
  }, []);

  if (!installEvent) return null;
  return (
    <button
      type="button"
      className="btn fixed bottom-[4.5rem] start-3 z-30 gap-1.5 rounded-full px-3.5 py-2 text-xs shadow-lg md:bottom-6 md:start-6 md:text-sm"
      onClick={async () => {
        try {
          await installEvent.prompt();
        } finally {
          setInstallEvent(null);
        }
      }}
    >
      {t('install')}
    </button>
  );
}
