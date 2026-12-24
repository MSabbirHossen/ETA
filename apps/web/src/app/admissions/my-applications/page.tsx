"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AdmissionStatus, type ISafeAdmissionApplication } from '@eta/types';
import { ProtectedRoute } from '../../../components/auth/ProtectedRoute';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import type { SiteTranslations } from '../../../i18n/dictionaries/site';
import { apiClient } from '../../../lib/api-client';

interface Application extends Omit<ISafeAdmissionApplication, 'courseId' | 'programId' | 'batchId'> {
  courseId?: { _id: string; title: string } | null;
  programId?: { _id: string; name: string } | null;
  batchId?: { _id: string; batchName: string } | null;
}

const STATUS_NAMES: Record<string, keyof SiteTranslations> = {
  [AdmissionStatus.DRAFT]: 'appDraft',
  [AdmissionStatus.SUBMITTED]: 'appSubmitted',
  [AdmissionStatus.UNDER_REVIEW]: 'appUnderReview',
  [AdmissionStatus.SHORTLISTED]: 'appShortlisted',
  [AdmissionStatus.APPROVED]: 'appApproved',
  [AdmissionStatus.ENROLLED]: 'appEnrolled',
  [AdmissionStatus.WAITLISTED]: 'appWaitlisted',
  [AdmissionStatus.REJECTED]: 'appRejected',
  [AdmissionStatus.WITHDRAWN]: 'appWithdrawn',
};
const CLOSED: AdmissionStatus[] = [AdmissionStatus.ENROLLED, AdmissionStatus.WITHDRAWN, AdmissionStatus.REJECTED];

function MyApplications() {
  const { t, formatDate } = useI18n();
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<Application | null>(null);

  const load = useCallback(
    () => apiClient.get<Application[]>('/admissions/me').then((list) => setApplications(list ?? [])),
    [],
  );

  useEffect(() => {
    let active = true;
    load().catch((err: Error) => {
      if (!active) return;
      setApplications([]);
      setError(err.message);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const apply = (
    <Link href="/admissions/apply" className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
      {t('site.newApplication')}
    </Link>
  );

  return (
    <>
      <PageHeading title={t('site.myApplications')} description={t('site.myApplicationsText')}>
        {applications && applications.length > 0 && apply}
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}
      {!applications ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : applications.length === 0 ? (
        !error && <EmptyState title={t('site.noApplications')}>{apply}</EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {applications.map((item) => (
            <li key={item._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-6 sm:p-5">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 dir="auto" className="font-semibold">{item.courseId?.title ?? t('site.course')}</h2>
                <p className="text-sm text-ink-2">
                  <bdi>{[item.batchId?.batchName, item.programId?.name].filter(Boolean).join(', ')}</bdi>
                </p>
                {item.submittedAt && (
                  <p className="text-sm text-ink-2">{t('site.sentOn', { date: formatDate(item.submittedAt) })}</p>
                )}
                {item.decisionReason && <p dir="auto" className="pt-1">{item.decisionReason}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Status value={item.status} text={STATUS_NAMES[item.status] && t(`site.${STATUS_NAMES[item.status]}`)} />
                {item.status === AdmissionStatus.DRAFT && (
                  <Link href="/admissions/apply" className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised">
                    {t('site.continueDraft')}
                  </Link>
                )}
                {!CLOSED.includes(item.status) && (
                  <button
                    type="button"
                    onClick={() => setWithdrawing(item)}
                    className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                  >
                    {t('site.withdraw')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {withdrawing && (
        <ConfirmDialog
          title={t('site.withdrawTitle')}
          body={t('site.withdrawText')}
          confirmLabel={t('site.withdraw')}
          destructive
          onClose={() => setWithdrawing(null)}
          onConfirm={async () => {
            await apiClient.post(`/admissions/${withdrawing._id}/withdraw`);
            await load();
          }}
        />
      )}
    </>
  );
}

export default function MyApplicationsPage() {
  return (
    <ProtectedRoute>
      <Page>
        <MyApplications />
      </Page>
    </ProtectedRoute>
  );
}
