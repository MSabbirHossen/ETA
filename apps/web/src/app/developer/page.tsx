'use client';

import { DeveloperInfo } from '../../components/developer/DeveloperInfo';
import { Page } from '../../components/layout/Page';
import { useI18n } from '../../i18n';

export default function DeveloperPage() {
  const { locale } = useI18n();
  return (
    <Page>
      <DeveloperInfo lang={locale} />
    </Page>
  );
}
