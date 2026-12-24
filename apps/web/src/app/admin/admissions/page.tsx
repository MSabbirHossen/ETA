"use client";

import { useCallback, useEffect, useState } from 'react';
import { AdmissionStatus, UserRole, type IAdmissionApplication } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { optional, RecordForm, text } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

interface Application extends Omit<IAdmissionApplication, 'courseId' | 'programId' | 'batchId' | 'applicantId'> {
  _id: string;
  courseId?: { title: string };
  programId?: { name: string };
  batchId?: { batchName: string };
  applicantId?: { name: string; email: string };
}

const FILTERS = [
  AdmissionStatus.SUBMITTED,
  AdmissionStatus.UNDER_REVIEW,
  AdmissionStatus.SHORTLISTED,
  AdmissionStatus.WAITLISTED,
  AdmissionStatus.APPROVED,
  AdmissionStatus.ENROLLED,
  AdmissionStatus.REJECTED,
];
const OPEN = [AdmissionStatus.SUBMITTED, AdmissionStatus.UNDER_REVIEW, AdmissionStatus.SHORTLISTED, AdmissionStatus.WAITLISTED];
const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised';

function Facts({ rows }: { rows: Array<[string, string | number | undefined | null]> }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.filter(([, value]) => value).map(([name, value]) => (
        <div key={name}>
          <dt className="text-sm text-ink-3">{name}</dt>
          <dd dir="auto" className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Admissions() {
  const { formatDate, formatDateTime } = useI18n();
  const { activeRole } = useAuth();
  const [items, setItems] = useState<Application[] | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [step, setStep] = useState<'note' | 'decide' | 'enrol' | null>(null);

  // Wait until typing pauses before searching
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ limit: '100' });
    if (status) params.set('status', status);
    if (query) params.set('search', query);
    return apiClient.get<Application[]>(`/admissions?${params}`).then((list) => list ?? []);
  }, [status, query]);
  useEffect(() => {
    let active = true;
    load()
      .then((list) => active && setItems(list))
      .catch((err: Error) => {
        if (!active) return;
        setItems([]);
        setNotice({ type: 'error', text: err.message });
      });
    return () => {
      active = false;
    };
  }, [load]);

  const done = async (message: string) => {
    setItems(await load());
    setStep(null);
    setOpenId(null);
    setNotice({ type: 'success', text: message });
  };
  const open = items?.find((item) => item._id === openId);
  const canDecide = activeRole === UserRole.ADMIN || activeRole === UserRole.SUPER_ADMIN;
  const nameOf = (item: Application) => item.personalInfo?.fullName || item.applicantId?.name || 'No name yet';
  const address = open?.personalInfo?.address;

  return (
    <>
      <PageHeading title="Admissions" description="Read each application, decide, then enrol the student." />
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search applications"
          placeholder="Search name, email or phone"
          className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-80"
        />
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status" className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm">
          <option value="">All applications</option>
          {FILTERS.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </select>
      </div>
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : items.length === 0 ? (
        <EmptyState title={status || query ? 'No application matches' : 'No applications yet'} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {items.map((item) => (
            <li key={item._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2"><bdi className="font-semibold">{nameOf(item)}</bdi><Status value={item.status} /></p>
                <p className="text-sm text-ink-2">
                  {[item.courseId?.title, item.batchId?.batchName].filter(Boolean).join(', ')}
                  <span className="block">{item.submittedAt ? `Sent ${formatDate(item.submittedAt)}` : 'Not sent yet'}</span>
                </p>
              </div>
              <button type="button" onClick={() => setOpenId(item._id)} aria-label={`Open the application of ${nameOf(item)}`} className={`${secondary} self-start sm:self-auto`}>Open</button>
            </li>
          ))}
        </ul>
      )}

      {open && !step && (
        <Dialog title={nameOf(open)} onClose={() => setOpenId(null)} wide>
          <div className="space-y-6">
            <Status value={open.status} />
            <Facts
              rows={[
                ['Course', open.courseId?.title],
                ['Batch', open.batchId?.batchName],
                ['Email', open.personalInfo?.email || open.applicantId?.email],
                ['Phone', open.personalInfo?.phone],
                ['Date of birth', open.personalInfo?.dateOfBirth && formatDate(open.personalInfo.dateOfBirth)],
                ['Gender', label(open.personalInfo?.gender)],
                ['ID number', open.personalInfo?.nationalId],
                ['Address', [address?.street, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean).join(', ')],
                ['Education', label(open.education?.highestLevel)],
                ['School or college', open.education?.institution],
                ['Year finished', open.education?.graduationYear],
                ['Result', open.education?.gradeOrGpa],
                ['Guardian', [open.guardianInfo?.name, label(open.guardianInfo?.relationship)].filter(Boolean).join(', ')],
                ['Guardian phone', open.guardianInfo?.phone],
                ['Guardian email', open.guardianInfo?.email],
              ]}
            />
            {open.documents?.length > 0 && (
              <div>
                <h3 className="font-semibold">Documents</h3>
                <ul className="mt-1">
                  {open.documents.map((file) => (
                    <li key={file.url}>
                      {/^https?:\/\//.test(file.url) ? (
                        <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-medium text-accent hover:underline">{file.title}</a>
                      ) : (
                        file.title
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {open.reviews && open.reviews.length > 0 && (
              <div>
                <h3 className="font-semibold">History</h3>
                <ol className="mt-2 space-y-3 text-sm">
                  {open.reviews.map((review, index) => (
                    <li key={index}>
                      <p><span className="font-medium">{label(review.status)}</span> <span className="text-ink-3">{formatDateTime(review.reviewedAt)}</span></p>
                      {review.decisionReason && <p dir="auto" className="text-ink-2">Told the applicant: {review.decisionReason}</p>}
                      {review.notes && <p dir="auto" className="text-ink-2">Office note: {review.notes}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {OPEN.includes(open.status) && <button type="button" onClick={() => setStep('note')} className={secondary}>Add note</button>}
              {canDecide && (OPEN.includes(open.status) || open.status === AdmissionStatus.APPROVED || open.status === AdmissionStatus.REJECTED) && (
                <button type="button" onClick={() => setStep('decide')} className={OPEN.includes(open.status) ? 'btn-brand-primary rounded-lg px-4 py-2 text-sm' : secondary}>
                  {OPEN.includes(open.status) ? 'Decide' : 'Change decision'}
                </button>
              )}
              {canDecide && open.status === AdmissionStatus.APPROVED && (
                <button type="button" onClick={() => setStep('enrol')} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">Enrol student</button>
              )}
            </div>
          </div>
        </Dialog>
      )}
      {open && step === 'note' && (
        <RecordForm
          title={`Note about ${nameOf(open)}`}
          fields={[
            {
              name: 'status',
              label: 'Stage',
              type: 'select',
              required: true,
              options: [
                { value: AdmissionStatus.UNDER_REVIEW, label: 'Under review' },
                { value: AdmissionStatus.SHORTLISTED, label: 'Shortlisted' },
              ],
            },
            { name: 'notes', label: 'Note', type: 'textarea', hint: 'Only the office sees this.' },
          ]}
          initial={{ status: open.status === AdmissionStatus.SHORTLISTED ? AdmissionStatus.SHORTLISTED : AdmissionStatus.UNDER_REVIEW, notes: '' }}
          submitLabel="Save"
          onClose={() => setStep(null)}
          onSubmit={async (values) => {
            await apiClient.post(`/admissions/${open._id}/review`, { status: values.status, reviewerNotes: optional(values.notes) });
            await done('Saved.');
          }}
        />
      )}
      {open && step === 'decide' && (
        <RecordForm
          title={`Decide about ${nameOf(open)}`}
          fields={[
            {
              name: 'decision',
              label: 'Decision',
              type: 'select',
              required: true,
              options: [
                { value: 'APPROVED', label: 'Accept' },
                { value: 'WAITLISTED', label: 'Put on the waiting list' },
                { value: 'REJECTED', label: 'Reject' },
              ],
            },
            { name: 'reason', label: 'Message to the applicant', type: 'textarea', required: true, minLength: 3, hint: 'The applicant reads this.' },
            { name: 'notes', label: 'Office note', type: 'textarea', hint: 'Only the office sees this.' },
          ]}
          initial={{ decision: '', reason: '', notes: '' }}
          submitLabel="Send decision"
          onClose={() => setStep(null)}
          onSubmit={async (values) => {
            await apiClient.post(`/admissions/${open._id}/decision`, {
              decision: values.decision,
              decisionReason: text(values.reason),
              reviewerNotes: optional(values.notes),
            });
            await done('Decision sent.');
          }}
        />
      )}
      {open && step === 'enrol' && (
        <ConfirmDialog
          title={`Enrol ${nameOf(open)}?`}
          body={`They become a student of ${[open.courseId?.title, open.batchId?.batchName].filter(Boolean).join(', ')} and can see its classes.`}
          confirmLabel="Enrol student"
          onConfirm={async () => {
            await apiClient.post(`/admissions/${open._id}/convert-to-student`, {});
            await done('Student enrolled. Add their fees under Finance.');
          }}
          onClose={() => setStep(null)}
        />
      )}
    </>
  );
}

export default function AdminAdmissionsPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <Admissions />
    </Page>
  );
}
