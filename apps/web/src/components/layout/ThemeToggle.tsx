"use client";

import React, { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useI18n } from '../../i18n';
import { getTheme, setTheme, subscribeToTheme } from '../../lib/theme';

export function ThemeToggle({ withLabel = false, className = '' }: { withLabel?: boolean; className?: string }) {
  const { t } = useI18n();
  const theme = useSyncExternalStore(subscribeToTheme, getTheme, () => 'light' as const);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = t(next === 'dark' ? 'site.darkMode' : 'site.lightMode');
  const Icon = next === 'dark' ? Moon : Sun;

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={withLabel ? undefined : label}
      className={className}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {withLabel && <span>{label}</span>}
    </button>
  );
}
