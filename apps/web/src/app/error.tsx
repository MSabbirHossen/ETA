"use client";

import { useEffect } from 'react';
import Link from 'next/link';
import { MessageScreen, primaryAction, secondaryAction } from '../components/layout/MessageScreen';
import { useI18n } from '../i18n';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessageScreen title={t('site.errorTitle')} text={t('site.errorText')}>
      <button type="button" onClick={reset} className={primaryAction}>
        {t('site.tryAgain')}
      </button>
      <Link href="/" className={secondaryAction}>
        {t('site.goHome')}
      </Link>
    </MessageScreen>
  );
}
