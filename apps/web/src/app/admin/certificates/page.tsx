"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CertificateStatus,
  CertificateType,
  UserRole,
  type CertificateEligibilityResult,
  type IBatch,
  type ICertificate,
  type ICourse,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { DownloadButton } from '../../../components/ui/DownloadButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { RecordForm, optional, text, type FormValues } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { Tabs } from '../../../components/ui/Tabs';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

type Action =
  | { kind: 'issue'; student: CertificateEligibilityResult }
  | { kind: 'revoke' | 'reissue'; certificate: ICertificate };

const select = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal';
const link = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';
const day = (value: string | Date) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function AdminCertificatesPage() {
  const [tab, setTab] = useState<'issued' | 'ready'>('issued');
  const [certificates, setCertificates] = useState<ICertificate[] | null>(null);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [batchId, setBatchId] = useState('');
  const [students, setStudents] = useState<{ batchId: string; list: CertificateEligibilityResult[] } | null>(null);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [action, setAction] = useState<Action | null>(null);

  const fail = useCallback((err: Error) => setNotice({ type: 'error', text: err.message }), []);

  useEffect(() => {
    let active = true;
    Promise.all([apiClient.get<ICourse[]>('/courses?limit=100'), apiClient.get<IBatch[]>('/batches?limit=100')])
      .then(([courseList, batchList]) => {
        if (!active) return;
        setCourses(courseList ?? []);
        setBatches(batchList ?? []);
        setBatchId(batchList?.[0]?._id ?? '');
      })
      .catch((err: Error) => active && fail(err));
    return () => {
      active = false;
    };
  }, [fail]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: '100' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      apiClient
        .get<ICertificate[]>(`/certificates?${params}`)
        .then((list) => active && setCertificates(list ?? []))
        .catch((err: Error) => {
          if (!active) return;
          setCertificates([]);
          fail(err);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, status, reload, fail]);

  const batch = batches.find((item) => item._id === batchId);

  useEffect(() => {
    if (tab !== 'ready' || !batch) return;
    let active = true;
    apiClient
      .get<CertificateEligibilityResult[]>(`/certificates/eligibility?courseId=${batch.courseId}&batchId=${batch._id}`)
      .then((list) => active && setStudents({ batchId: batch._id, list: list ?? [] }))
      .catch((err: Error) => {
        if (!active) return;
        setStudents({ batchId: batch._id, list: [] });
        fail(err);
      });
    return () => {
      active = false;
    };
  }, [tab, batch, reload, fail]);

  const done = (message: string) => {
    setAction(null);
    setNotice({ type: 'success', text: message });
    setReload((count) => count + 1);
  };

  const issue = async (student: CertificateEligibilityResult, values: FormValues) => {
    await apiClient.post('/certificates/issue', {
      studentId: student.studentId,
      courseId: student.courseId,
      batchId: student.batchId,
      certificateType: values.certificateType,
      allowOverride: !student.eligible,
      overrideReason: student.eligible ? undefined : text(values.reason),
    });
    done(`Certificate issued to ${student.studentName}.`);
  };

  const shownStudents = students?.batchId === batchId ? students.list : null;

  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <PageHeading
        title="Certificates"
        description="Issue certificates to students who finished a batch. Anyone can check one with its code."
      />
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <Tabs
        label="Section"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'issued', name: 'Issued' },
          { id: 'ready', name: 'Students by batch' },
        ]}
      />

      {tab === 'issued' ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search certificates"
              placeholder="Student, course or certificate number"
              className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
            />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Status"
              className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
            >
              <option value="">All certificates</option>
              {[CertificateStatus.ISSUED, CertificateStatus.REVOKED, CertificateStatus.REPLACED].map((value) => (
                <option key={value} value={value}>{label(value)}</option>
              ))}
            </select>
          </div>
          {!certificates ? (
            <div className="flex justify-center py-20"><ETALoader size="md" label="Loading certificates" /></div>
          ) : certificates.length === 0 ? (
            <EmptyState
              title={search || status ? 'No certificate matches' : 'No certificates yet'}
              description={search || status ? 'Change the search or the status.' : 'Open Students by batch to issue the first one.'}
            />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {certificates.map((certificate) => (
                <li key={certificate.id} className="flex flex-col gap-2 px-4 py-3.5 lg:flex-row lg:items-center lg:gap-6">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{certificate.credentialSnapshot?.studentName}</p>
                    <p className="text-sm text-ink-2">
                      {certificate.credentialSnapshot?.courseTitle}, issued {day(certificate.issuedAt)},{' '}
                      <span className="bidi-ltr">{certificate.certificateNumber}</span>
                    </p>
                  </div>
                  <div className="-mx-2 flex flex-wrap items-center gap-1 lg:mx-0">
                    <span className="mx-2"><Status value={certificate.status} /></span>
                    <DownloadButton
                      endpoint={`/certificates/${certificate.id}/download`}
                      filename={`certificate-${certificate.certificateNumber}.pdf`}
                    >
                      PDF
                    </DownloadButton>
                    <Link href={`/certificate/verify/${certificate.verificationCode}`} className={link}>Check page</Link>
                    {certificate.status === CertificateStatus.ISSUED && (
                      <>
                        <button type="button" className={link} onClick={() => setAction({ kind: 'reissue', certificate })}>Replace</button>
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                          onClick={() => setAction({ kind: 'revoke', certificate })}
                        >
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : batches.length === 0 ? (
        <EmptyState title="No batches yet" description="Certificates are issued to students of a batch." />
      ) : (
        <>
          <label className="block max-w-md text-sm font-medium">
            Batch
            <select value={batchId} onChange={(event) => setBatchId(event.target.value)} className={select}>
              {courses.map((course) => {
                const items = batches.filter((item) => item.courseId === course._id);
                return items.length === 0 ? null : (
                  <optgroup key={course._id} label={course.title}>
                    {items.map((item) => (
                      <option key={item._id} value={item._id}>{item.batchName} ({item.batchCode})</option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
          {!shownStudents ? (
            <div className="flex justify-center py-20"><ETALoader size="md" label="Checking students" /></div>
          ) : shownStudents.length === 0 ? (
            <EmptyState title="No students in this batch" />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {shownStudents.map((student) => (
                <li key={student.studentId} className="flex flex-col gap-2 px-4 py-3.5 md:flex-row md:items-center md:gap-6">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{student.studentName}</p>
                    <p className="text-sm text-ink-2">
                      {student.existingCertificate
                        ? 'Already has a certificate'
                        : student.eligible
                          ? 'Meets every requirement'
                          : student.reasons.join('. ')}
                    </p>
                  </div>
                  {!student.existingCertificate && (
                    <button type="button" className={`${link} -mx-2 self-start md:mx-0 md:self-auto`} onClick={() => setAction({ kind: 'issue', student })}>
                      {student.eligible ? 'Issue certificate' : 'Issue anyway'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {action?.kind === 'issue' && (
        <RecordForm
          title={`Certificate for ${action.student.studentName}`}
          submitLabel="Issue certificate"
          fields={[
            { name: 'certificateType', label: 'Type', type: 'select', required: true, options: Object.values(CertificateType).map((value) => ({ value, label: label(value) })) },
            ...(action.student.eligible
              ? []
              : [{ name: 'reason', label: 'Why issue it without meeting the requirements', type: 'textarea' as const, required: true, minLength: 5, maxLength: 500 }]),
          ]}
          initial={{ certificateType: CertificateType.COURSE_COMPLETION, reason: '' }}
          onClose={() => setAction(null)}
          onSubmit={(values) => issue(action.student, values)}
        />
      )}
      {(action?.kind === 'revoke' || action?.kind === 'reissue') && (
        <RecordForm
          title={action.kind === 'revoke' ? 'Revoke certificate' : 'Replace certificate'}
          intro={
            action.kind === 'revoke'
              ? `Anyone who checks ${action.certificate.certificateNumber} will see that it is no longer valid. This cannot be undone.`
              : `${action.certificate.certificateNumber} stops being valid and a new certificate takes its place.`
          }
          submitLabel={action.kind === 'revoke' ? 'Revoke certificate' : 'Replace certificate'}
          fields={[{ name: 'reason', label: 'Reason', type: 'textarea', required: true, minLength: 5, maxLength: 500 }]}
          initial={{ reason: '' }}
          onClose={() => setAction(null)}
          onSubmit={async (values) => {
            await apiClient.post(`/certificates/${action.certificate.id}/${action.kind}`, { reason: optional(values.reason) });
            done(action.kind === 'revoke' ? 'Certificate revoked.' : 'Certificate replaced.');
          }}
        />
      )}
    </Page>
  );
}
