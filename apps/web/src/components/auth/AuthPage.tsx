"use client";

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useI18n } from '../../i18n';
import { ETALogo } from '../brand/ETALogo';
import { LanguageSelector } from '../layout/LanguageSelector';

interface AuthPageProps {
  title: string;
  text?: string;
  children: ReactNode;
  footer: ReactNode;
}

export const authField = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2.5 text-base font-normal';
export const authButton = 'btn-brand-primary w-full rounded-lg py-3 disabled:opacity-50';

export function AuthPage({ title, text, children, footer }: AuthPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/"><ETALogo variant="full" height={40} priority /></Link>
        <LanguageSelector variant="compact" />
      </header>
      <main id="content" className="mx-auto w-full max-w-sm flex-1 px-4 pb-16 pt-8 sm:pt-16">
        <h1 className="text-3xl font-bold">{title}</h1>
        {text && <p className="mt-2 text-ink-2">{text}</p>}
        <div className="mt-8 space-y-6">{children}</div>
        <p className="mt-8 text-sm text-ink-2">{footer}</p>
      </main>
    </div>
  );
}

export function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex w-full items-center justify-center gap-3 rounded-lg border border-line-strong bg-surface py-3 font-semibold hover:bg-raised disabled:opacity-50"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
        </svg>
        {t('site.continueGoogle')}
      </button>
      <div className="flex items-center gap-3 text-sm text-ink-3">
        <span className="h-px flex-1 bg-line-strong" />
        {t('site.orEmail')}
        <span className="h-px flex-1 bg-line-strong" />
      </div>
    </>
  );
}
