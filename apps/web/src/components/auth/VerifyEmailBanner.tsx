"use client";

import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { useEmailVerification } from './useEmailVerification';

export function VerifyEmailBanner() {
  const { status, needsEmailVerification } = useAuth();
  const { t } = useI18n();
  const { message, busy, resend, confirm } = useEmailVerification();

  if (status !== 'authenticated' || !needsEmailVerification) return null;

  return (
    <div role="status" className="border-t border-warn-line bg-warn-soft text-sm text-ink">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 sm:px-6 lg:px-8">
        <p className="min-w-0 flex-1 basis-64">{message ?? t('site.verifyBanner')}</p>
        <button type="button" disabled={busy} onClick={resend} className="min-h-9 font-semibold underline">
          {t('site.verifyResend')}
        </button>
        <button type="button" disabled={busy} onClick={confirm} className="min-h-9 font-semibold underline">
          {t('site.verifyDone')}
        </button>
      </div>
    </div>
  );
}
