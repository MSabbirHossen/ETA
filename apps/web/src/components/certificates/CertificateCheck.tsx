"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { CertificateVerificationResponse } from '@eta/types';
import { useI18n } from '../../i18n';
import { ApiClientError, apiClient } from '../../lib/api-client';
import { ETALoader } from '../brand/ETALoader';
import { Page } from '../layout/Page';
import { useRecords } from '../records/useRecords';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';

/** Null when no certificate has the code; other failures are reported as failures */
const load = (code: string) =>
  apiClient
    .get<CertificateVerificationResponse>(`/certificates/verify/${encodeURIComponent(code)}`, { requiresAuth: false })
    .then((certificate) => ({ certificate: certificate as CertificateVerificationResponse | null }))
    .catch((err) => {
      if (err instanceof ApiClientError && (err.statusCode === 404 || err.statusCode === 400)) return { certificate: null };
      throw err;
    });

function Result({ code }: { code: string }) {
  const { t, formatDate } = useI18n();
  const { data, error } = useRecords(code, load);

  if (error) return <Notice type="error">{error}</Notice>;
  if (!data) return <div className="flex justify-center py-12"><ETALoader size="md" label={t('common.loading')} /></div>;

  const { certificate } = data;
  const valid = certificate?.valid === true && !certificate.isRevoked && !certificate.isReplaced;
  const [title, text] = !certificate
    ? [t('site.certNotFound'), t('site.certNotFoundText')]
    : valid
      ? [t('site.certValid'), t('site.certValidText')]
      : certificate.isReplaced
        ? [
            t('site.certReplaced'),
            certificate.replacementCertificateNumber
              ? t('site.certReplacedText', { number: certificate.replacementCertificateNumber })
              : '',
          ]
        : [t('site.certRevoked'), t('site.certRevokedText')];
  const Icon = valid ? CheckCircle2 : XCircle;

  return (
    <section aria-live="polite" className="max-w-2xl overflow-hidden rounded-xl border border-line bg-surface">
      <div className={`flex gap-3 p-5 ${valid ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
        <Icon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm">{text}</p>
        </div>
      </div>
      {certificate && (
        <>
          <dl className="grid gap-x-8 gap-y-4 p-5 sm:grid-cols-2">
            {[
              [t('site.issuedTo'), certificate.studentName],
              [t('site.course'), certificate.courseTitle],
              [t('site.issuedOn'), formatDate(certificate.issuedAt)],
              [t('site.certificateNumber'), certificate.certificateNumber],
            ].map(([name, value]) => (
              <div key={name}>
                <dt className="text-sm text-ink-2">{name}</dt>
                <dd className="font-semibold"><bdi>{value}</bdi></dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-line p-4 print:hidden">
            <button type="button" onClick={() => window.print()} className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised">
              {t('site.print')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function CertificateCheck({ code = '' }: { code?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [value, setValue] = useState(code);

  return (
    <Page>
      <PageHeading title={t('site.checkCertificate')} description={t('site.checkIntro')} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) router.push(`/certificate/verify/${encodeURIComponent(value.trim())}`);
        }}
        className="flex max-w-2xl gap-2 print:hidden"
      >
        <input
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={t('site.certificateCode')}
          placeholder={t('site.certificateCode')}
          autoComplete="off"
          spellCheck={false}
          className="h-12 min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-4 text-base"
        />
        <button type="submit" className="btn-brand-primary h-12 rounded-lg px-6">{t('site.check')}</button>
      </form>
      {code && <Result code={code} />}
    </Page>
  );
}
