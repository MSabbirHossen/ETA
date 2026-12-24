"use client";

import { useState, type ReactNode } from 'react';
import { apiClient } from '../../lib/api-client';
import { useI18n } from '../../i18n';
import type { SiteTranslations } from '../../i18n/dictionaries/site';
import { ETALoader } from '../brand/ETALoader';
import { useRecords } from '../records/useRecords';
import { EmptyState } from '../ui/EmptyState';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';

export interface Child {
  linkId: string;
  student: { _id: string; name: string; email: string };
  enrollments: Array<{
    _id: string;
    status: string;
    courseId: { _id?: string; title: string } | null;
    batchId: { _id?: string; batchName: string } | null;
  }>;
}

const loadChildren = () => apiClient.get<Child[]>('/guardians/my-students').then((list) => list ?? []);

/** A page about one of the guardian's children, with a picker when there are several */
export function Children({ title, description, children }: {
  title: keyof SiteTranslations;
  description: keyof SiteTranslations;
  children: (child: Child) => ReactNode;
}) {
  const { t } = useI18n();
  const { data, error } = useRecords('me', loadChildren);
  const [chosen, setChosen] = useState('');
  const child = data?.find((item) => item.student._id === chosen) ?? data?.[0];

  return (
    <>
      <PageHeading title={t(`site.${title}`)} description={t(`site.${description}`)}>
        {data && data.length > 1 && child && (
          <label className="text-sm font-medium">
            {t('site.student')}
            <select
              value={child.student._id}
              onChange={(event) => setChosen(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-line-strong bg-field px-3 py-2 font-normal"
            >
              {data.map((item) => (
                <option key={item.student._id} value={item.student._id}>{item.student.name}</option>
              ))}
            </select>
          </label>
        )}
      </PageHeading>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !data ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : !child ? (
        <EmptyState title={t('site.noChildren')} description={t('site.noChildrenText')} />
      ) : (
        <>
          <h2 dir="auto" className="text-xl font-semibold">{child.student.name}</h2>
          {children(child)}
        </>
      )}
    </>
  );
}
