"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AssignmentStatus,
  SubmissionStatus,
  SubmissionType,
  UserRole,
  type IAssignment,
  type IAssignmentSubmission,
  type ICourse,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

interface Loaded {
  assignments: IAssignment[];
  submissions: IAssignmentSubmission[];
  courses: ICourse[];
  now: number;
}

const load = async (): Promise<Loaded> => {
  const [assignments, submissions, courses] = await Promise.all([
    apiClient.get<IAssignment[]>('/assignments'),
    apiClient.get<IAssignmentSubmission[]>('/assignments/submissions/me'),
    apiClient.get<ICourse[]>('/courses?mine=true'),
  ]);
  return { assignments: assignments ?? [], submissions: submissions ?? [], courses: courses ?? [], now: Date.now() };
};

function isOpen(assignment: IAssignment, now: number) {
  if (assignment.status !== AssignmentStatus.PUBLISHED) return false;
  if (assignment.closesAt && now > Date.parse(assignment.closesAt)) return false;
  return assignment.allowLateSubmission || now <= Date.parse(assignment.dueDate);
}

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-base font-normal';

function AssignmentDialog({ assignment, submissions, now, onClose, onHandedIn }: {
  assignment: IAssignment;
  submissions: IAssignmentSubmission[];
  now: number;
  onClose: () => void;
  onHandedIn: () => Promise<void>;
}) {
  const { t, formatDateTime } = useI18n();
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const attemptsLeft = Math.max(0, assignment.maxAttempts - submissions.length);
  const type = assignment.submissionType;
  const both = type === SubmissionType.MIXED;

  const handIn = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setMessage(null);
    try {
      await apiClient.post(`/assignments/${assignment._id}/submissions`, {
        textContent: text.trim() || null,
        url: url.trim() || null,
      });
      await onHandedIn();
      setText('');
      setUrl('');
      setMessage({ type: 'success', text: t('site.handedInDone') });
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setWorking(false);
    }
  };

  return (
    <Dialog title={assignment.title} onClose={onClose} wide>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-ink-2">
            {t('site.dueBy', { date: formatDateTime(assignment.dueDate) })}, {t('site.maxMarks', { count: assignment.totalMarks })}
          </p>
          <p dir="auto" className="mt-3 whitespace-pre-line leading-relaxed">{assignment.instructions}</p>
          {assignment.attachments.length > 0 && (
            <ul className="mt-3 space-y-1">
              {assignment.attachments.map((file, index) => (
                <li key={file}>
                  <a href={file} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                    {t('site.file', { count: index + 1 })}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        {message && <Notice type={message.type}>{message.text}</Notice>}

        {submissions.length > 0 && (
          <section>
            <h3 className="font-semibold">{t('site.yourWork')}</h3>
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {submissions.map((item) => (
                <li key={item._id} className="space-y-2 p-4 text-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {t('site.attempt', { count: item.attemptNumber })}, {formatDateTime(item.submittedAt)}
                    </span>
                    <SubmissionState submission={item} total={assignment.totalMarks} />
                  </p>
                  {item.textContent && <p dir="auto" className="whitespace-pre-line text-ink-2">{item.textContent}</p>}
                  {item.url && (
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="block break-all text-accent hover:underline">
                      <bdi>{item.url}</bdi>
                    </a>
                  )}
                  {item.feedback && (
                    <p dir="auto" className="rounded-lg bg-raised p-3">
                      <span className="font-semibold">{t('site.teacherNote')}: </span>
                      {item.feedback}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {attemptsLeft === 0 ? (
          <p className="text-sm text-ink-2">{t('site.noAttemptsLeft')}</p>
        ) : !isOpen(assignment, now) ? (
          <p className="text-sm text-ink-2">{t('site.handInClosed')}</p>
        ) : type === SubmissionType.FILE ? (
          <Notice type="error">{t('site.filesNotYet')}</Notice>
        ) : (
          <form onSubmit={handIn} className="space-y-4 border-t border-line pt-5">
            {type !== SubmissionType.URL && (
              <label className="block text-sm font-medium">
                {t('site.yourAnswer')}
                <textarea rows={6} dir="auto" required={!both || !url.trim()} value={text} onChange={(event) => setText(event.target.value)} className={field} />
              </label>
            )}
            {type !== SubmissionType.TEXT && (
              <label className="block text-sm font-medium">
                {t('site.linkToWork')}
                <input type="url" dir="ltr" required={!both || !text.trim()} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" className={field} />
                <span className="mt-1 block font-normal text-ink-2">{t('site.linkHint')}</span>
              </label>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-2">
                {t('site.attemptsLeft', { count: attemptsLeft })}
                {now > Date.parse(assignment.dueDate) && assignment.latePenalty > 0 && <span className="block">{t('site.lateAllowed')}</span>}
              </p>
              <button type="submit" disabled={working} className="btn-brand-primary rounded-lg px-5 py-2.5 disabled:opacity-50">
                {t('site.handIn')}
              </button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}

function SubmissionState({ submission, total }: { submission: IAssignmentSubmission; total: number }) {
  const { t } = useI18n();
  if (submission.status === SubmissionStatus.RESUBMISSION_REQUESTED) return <Status value="late" text={t('site.doAgain')} />;
  if (typeof submission.score === 'number') {
    return <Status value="graded" text={`${t('site.graded')}: ${submission.score} / ${total}`} />;
  }
  return submission.isLate ? (
    <Status value="late" text={t('site.handedInLate')} />
  ) : (
    <Status value="submitted" text={t('site.handedIn')} />
  );
}

function Assignments() {
  const { t, formatDateTime } = useI18n();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const reload = useCallback(async () => setData(await load()), []);
  useEffect(() => {
    let active = true;
    load()
      .then((result) => active && setData(result))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  if (error) return <Notice type="error">{error}</Notice>;
  if (!data) return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  if (data.assignments.length === 0) return <EmptyState title={t('site.noAssignments')} />;

  const workFor = (id: string) => data.submissions.filter((item) => item.assignmentId === id);
  const selected = data.assignments.find((item) => item._id === openId);

  return (
    <>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {data.assignments.map((assignment) => {
          const latest = workFor(assignment._id)[0];
          return (
            <li key={assignment._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
              <div className="min-w-0 flex-1">
                <h2 dir="auto" className="font-semibold">{assignment.title}</h2>
                <p className="text-sm text-ink-2">
                  <bdi>{data.courses.find((course) => course._id === assignment.courseId)?.title}</bdi>
                  <span className="block">{t('site.dueBy', { date: formatDateTime(assignment.dueDate) })}</span>
                </p>
              </div>
              <div className="flex items-center justify-between gap-4">
                {latest ? (
                  <SubmissionState submission={latest} total={assignment.totalMarks} />
                ) : isOpen(assignment, data.now) ? (
                  <Status value="pending" text={t('site.toDo')} />
                ) : (
                  <Status value="absent" text={t('site.missed')} />
                )}
                <button
                  type="button"
                  onClick={() => setOpenId(assignment._id)}
                  aria-label={`${t('site.openAssignment')}: ${assignment.title}`}
                  className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised"
                >
                  {t('site.openAssignment')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {selected && (
        <AssignmentDialog
          assignment={selected}
          submissions={workFor(selected._id)}
          now={data.now}
          onClose={() => setOpenId(null)}
          onHandedIn={reload}
        />
      )}
    </>
  );
}

export default function StudentAssignmentsPage() {
  const { t } = useI18n();
  return (
    <Page roles={[UserRole.STUDENT]}>
      <PageHeading title={t('site.assignments')} description={t('site.assignmentsText')} />
      <Assignments />
    </Page>
  );
}
