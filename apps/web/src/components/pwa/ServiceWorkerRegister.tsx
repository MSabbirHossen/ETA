"use client";

import React, { useEffect, useState, useCallback, useSyncExternalStore } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n';

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOfflineSnapshot() {
  return !navigator.onLine;
}

function getServerOfflineSnapshot() {
  return false;
}

export function ServiceWorkerRegister() {
  const { t } = useI18n();
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const isOffline = useSyncExternalStore(subscribeOnline, getOfflineSnapshot, getServerOfflineSnapshot);

  // Register Service Worker safely
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    // In local development, unregister any active service worker and purge caches
    // so Turbopack hot module reload never serves stale chunks.
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const reg of registrations) {
          reg.unregister();
        }
      });
      if ('caches' in window) {
        caches.keys().then((keys) => {
          for (const key of keys) {
            caches.delete(key);
          }
        });
      }
      return;
    }

    // Register SW
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        // If an updated worker is already waiting for an existing controlled page
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
          setUpdateAvailable(true);
        }

        // Listen for new worker installed and waiting
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setWaitingWorker(newWorker);
                setUpdateAvailable(true);
              }
            });
          }
        });
      })
      .catch((err) => {
        console.warn('[PWA] Service Worker registration skipped or failed:', err);
      });

    // Listen for controlling service worker change
    let hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        // First install: the page has become controlled for the first time. Do NOT reload!
        hadController = true;
        return;
      }
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }, []);

  const handleApplyUpdate = useCallback(() => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    setUpdateAvailable(false);
  }, [waitingWorker]);

  return (
    <>
      {/* 1. Offline Mode Alert Toast */}
      {isOffline && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-warn-soft text-ink font-semibold text-xs shadow-xl border border-warn-line"
        >
          <WifiOff className="w-4 h-4" />
          <span>{t('offline.title')}</span>
        </aside>
      )}

      {/* 2. New Version Available Banner */}
      {updateAvailable && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-3 p-3.5 rounded-lg bg-surface text-ink text-xs shadow-xl border border-accent-line"
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand " />
            <span className="font-medium">{t('pwa.updateAvailable')}</span>
          </div>
          <button
            onClick={handleApplyUpdate}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('pwa.refreshToUpdate')}</span>
          </button>
        </aside>
      )}
    </>
  );
}
