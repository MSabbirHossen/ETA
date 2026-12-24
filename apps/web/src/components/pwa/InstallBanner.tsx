"use client";

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useI18n } from '../../i18n';

interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  prompt(): Promise<void>;
}

const DISMISSED_KEY = 'eta_install_dismissed_at';
const QUIET_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

function wasDismissedRecently(): boolean {
  try {
    const dismissedAt = Number(localStorage.getItem(DISMISSED_KEY));
    return dismissedAt > 0 && Date.now() - dismissedAt < QUIET_PERIOD_MS;
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch {
    // Storage is blocked: the choice lasts for this page only
  }
}

/** iPhone and iPad have no install event, so visitors there need to be told the steps */
function needsIosSteps(): boolean {
  const { userAgent, platform, maxTouchPoints } = navigator;
  // An iPad introduces itself as a Mac, but no Mac has a touch screen
  const isIos = /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  // Browsers inside other apps, such as Facebook, cannot add to the home screen
  const isFullBrowser = userAgent.includes('Safari/');
  const isInstalled = window.matchMedia('(display-mode: standalone)').matches;
  return isIos && isFullBrowser && !isInstalled && !wasDismissedRecently();
}

function isAndroid(): boolean {
  return /Android/.test(navigator.userAgent);
}

const subscribeToNothing = () => () => {};
const onServer = () => false;

export function InstallBanner() {
  const { t } = useI18n();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [closed, setClosed] = useState(false);
  const showIosSteps = useSyncExternalStore(subscribeToNothing, needsIosSteps, onServer);
  const onAndroid = useSyncExternalStore(subscribeToNothing, isAndroid, onServer);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      // Our banner replaces the browser's own one
      event.preventDefault();
      if (!wasDismissedRecently()) setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => setInstallEvent(null);

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const dismiss = () => {
    rememberDismissal();
    setClosed(true);
  };

  const install = async () => {
    if (!installEvent) return;
    // The browser allows each event to be used only once
    setInstallEvent(null);
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'dismissed') dismiss();
  };

  if (closed || (!installEvent && !showIosSteps)) return null;

  const installText = onAndroid ? t('pwa.installPrompt') : t('pwa.installPromptDesktop');

  return (
    <aside
      role="status"
      aria-live="polite"
      data-testid="install-banner"
      className="fixed bottom-16 right-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-3 p-3.5 rounded-lg bg-canvas text-ink text-xs border border-line sm:max-w-md"
    >
      {!installEvent && <Share aria-hidden className="w-4 h-4 shrink-0 text-ink-2" />}
      <span className="text-ink-2">{installEvent ? installText : t('pwa.installPromptIos')}</span>
      {installEvent && (
        <button
          onClick={install}
          className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-semibold transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{onAndroid ? t('pwa.installButton') : t('pwa.installButtonDesktop')}</span>
        </button>
      )}
      <button
        onClick={dismiss}
        className="shrink-0 p-1 rounded-lg text-ink-3 hover:text-ink cursor-pointer"
        aria-label={t('pwa.dismiss')}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </aside>
  );
}
