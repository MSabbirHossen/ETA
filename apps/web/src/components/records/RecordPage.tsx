"use client";

import type { ReactNode } from 'react';
import { UserRole } from '@eta/types';
import { useI18n } from '../../i18n';
import type { SiteTranslations } from '../../i18n/dictionaries/site';
import { ETALoader } from '../brand/ETALoader';
import { Page } from '../layout/Page';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { useRecords } from './useRecords';

interface RecordPageProps<T> {
  title: keyof SiteTranslations;
  description: keyof SiteTranslations;
  /** Defined outside the component, so that it stays the same between renders */
  load: () => Promise<T>;
  children: (data: T) => ReactNode;
}

function Records<T>({ title, description, load, children }: RecordPageProps<T>) {
  const { t } = useI18n();
  const { data, error } = useRecords('me', load);
  return (
    <>
      <PageHeading title={t(`site.${title}`)} description={t(`site.${description}`)} />
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : data ? (
        children(data)
      ) : (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      )}
    </>
  );
}

/** One of the signed-in student's own lists */
export function RecordPage<T>(props: RecordPageProps<T>) {
  return (
    <Page roles={[UserRole.STUDENT]}>
      <Records {...props} />
    </Page>
  );
}
