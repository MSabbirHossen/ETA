"use client";

import { MessageScreen, primaryAction } from '../../components/layout/MessageScreen';
import { useI18n } from '../../i18n';

export default function OfflinePage() {
  const { t } = useI18n();
  return (
    <MessageScreen title={t('site.offlineTitle')} text={t('site.offlineText')}>
      <button type="button" onClick={() => window.location.reload()} className={primaryAction}>
        {t('site.tryAgain')}
      </button>
    </MessageScreen>
  );
}
