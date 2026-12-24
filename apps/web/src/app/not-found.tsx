"use client";

import Link from 'next/link';
import { MessageScreen, primaryAction, secondaryAction } from '../components/layout/MessageScreen';
import { useI18n } from '../i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <MessageScreen title={t('site.notFoundTitle')} text={t('site.notFoundText')}>
      <Link href="/" className={primaryAction}>
        {t('site.goHome')}
      </Link>
      <Link href="/search" className={secondaryAction}>
        {t('nav.search')}
      </Link>
    </MessageScreen>
  );
}
