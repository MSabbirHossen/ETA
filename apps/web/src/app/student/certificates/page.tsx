"use client";

import Link from 'next/link';
import { CertificateStatus, type ICertificate } from '@eta/types';
import { RecordPage } from '../../../components/records/RecordPage';
import { DownloadButton } from '../../../components/ui/DownloadButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const load = () => apiClient.get<ICertificate[]>('/certificates/me').then((list) => list ?? []);

function Certificates({ certificates }: { certificates: ICertificate[] }) {
  const { t, formatDate } = useI18n();
  if (certificates.length === 0) {
    return <EmptyState title={t('site.noCertificates')} description={t('site.noCertificatesText')} />;
  }
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {certificates.map((certificate) => {
        const valid = certificate.status === CertificateStatus.ISSUED;
        return (
          <li key={certificate.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 dir="auto" className="font-semibold">{certificate.credentialSnapshot?.courseTitle ?? certificate.title}</h2>
              <p className="text-sm text-ink-2">
                {t('site.issuedOn')} {formatDate(certificate.issuedAt)},{' '}
                <span className="bidi-ltr">{certificate.certificateNumber}</span>
              </p>
            </div>
            <div className="-mx-2 flex flex-wrap items-center gap-1 sm:mx-0">
              {!valid && <Status value={certificate.status} text={t('site.certRevoked')} />}
              {valid && (
                <DownloadButton
                  endpoint={`/certificates/${certificate.id}/download`}
                  filename={`certificate-${certificate.certificateNumber}.pdf`}
                >
                  {t('site.downloadPdf')}
                </DownloadButton>
              )}
              <Link
                href={`/certificate/verify/${certificate.verificationCode}`}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised"
              >
                {t('site.checkPage')}
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function StudentCertificatesPage() {
  return (
    <RecordPage title="certificates" description="certificatesText" load={load}>
      {(certificates) => <Certificates certificates={certificates} />}
    </RecordPage>
  );
}
