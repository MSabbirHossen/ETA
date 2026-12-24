"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AssignmentStatus,
  SubmissionStatus,
  SubmissionType,
  type IAIRubricFeedback,
  type IAssignment,
  type IAssignmentSubmission,
} from '@eta/types';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { ETALoader } from '../brand/ETALoader';
import { ConfirmDialog, type Confirmation } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { RecordForm, dateFromToday, text, toTimeInput, type FormField, type FormValues } from '../ui/RecordForm';
import { Status } from '../ui/Status';
import { useTeachingAreas } from './useTeachingAreas';

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal';
const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';
const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';

/** File hand-ins are left out until the site can store private files */
const HAND_IN = [
  { value: SubmissionType.MIXED, label: 'Text or a link' },
  { value: SubmissionType.TEXT, label: 'Text only' },
  { value: SubmissionType.URL, label: 'A link only' },
];

const isGraded = (item: IAssignmentSubmission) => typeof item.score === 'number';

function Grading({ assignment, submission, onClose, onSaved }: {
  assignment: IAssignment;
  submission: IAssignmentSubmission;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [score, setScore] = useState(isGraded(submission) ? String(submission.score) : '');
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [privateNotes, setPrivateNotes] = useState(submission.privateNotes ?? '');
  const [again, setAgain] = useState(submission.status === SubmissionStatus.RESUBMISSION_REQUESTED);
  const [draft, setDraft] = useState<IAIRubricFeedback | null>(null);
  const [working, setWorking] = useState<'save' | 'draft' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'save' | 'draft', action: () => Promise<void>) => {
    setWorking(kind);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    }
    setWorking(null);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    void run('save', async () => {
      await apiClient.patch(`/submissions/${submission._id}/review`, {
        score: score === '' ? null : Number(score),
        feedback: feedback.trim(),
        privateNotes: privateNotes.trim(),
        status: again ? SubmissionStatus.RESUBMISSION_REQUESTED : SubmissionStatus.GRADED,
      });
      await onSaved();
    });
  };

  const suggest = () =>
    run('draft', async () => {
      const result = await apiClient.post<IAIRubricFeedback>('/ai/assignments/rubric-feedback', {
        assignmentId: assignment._id,
        submissionId: submission._id,
        studentContent: submission.textContent ?? '',
      });
      setDraft(result);
      if (result.feedback) setFeedback(result.feedback);
    });

  // The assistant scores out of 100, the assignment may not be
  const suggested =
    typeof draft?.suggestedScore === 'number' ? Math.round((draft.suggestedScore * assignment.totalMarks) / 100) : null;

  return (
    <Dialog title={`${submission.studentName ?? 'Student'}, attempt ${submission.attemptNumber}`} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5">
        <div className="space-y-2">
          {submission.textContent && (
            <p dir="auto" className="max-h-80 overflow-y-auto whitespace-pre-line rounded-lg bg-raised p-4 text-sm">{submission.textContent}</p>
          )}
          {submission.url && (
            <a href={submission.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm font-medium text-accent hover:underline">
              {submission.url}
            </a>
          )}
        </div>
        {draft && (
          <div className="space-y-2 rounded-lg border border-line p-4 text-sm">
            <p className="font-semibold">
              Suggestion from the assistant
              {suggested !== null && `: ${suggested} of ${assignment.totalMarks}`}
            </p>
            {draft.strengths.length > 0 && <p><span className="font-medium">Good:</span> {draft.strengths.join(', ')}</p>}
            {draft.areasForImprovement.length > 0 && <p><span className="font-medium">To improve:</span> {draft.areasForImprovement.join(', ')}</p>}
            <p className="text-ink-2">Check it before you save. The student sees only what is in the fields below.</p>
            {suggested !== null && (
              <button type="button" onClick={() => setScore(String(suggested))} className={`-ms-2 ${quiet}`}>Use this score</button>
            )}
          </div>
        )}
        <label className="block text-sm font-medium">
          Score out of {assignment.totalMarks}
          <input type="number" required={!again} min={0} max={assignment.totalMarks} step="0.5" value={score} onChange={(event) => setScore(event.target.value)} className={`${field} sm:max-w-40`} />
        </label>
        <div>
          <div className="flex items-end justify-between gap-3">
            <label htmlFor="feedback" className="text-sm font-medium">Feedback for the student</label>
            {submission.textContent && (
              <button type="button" onClick={suggest} disabled={working !== null} className={`${quiet} disabled:opacity-50`}>
                {working === 'draft' ? 'Writing a suggestion' : 'Suggest feedback'}
              </button>
            )}
          </div>
          <textarea id="feedback" rows={4} dir="auto" maxLength={5000} value={feedback} onChange={(event) => setFeedback(event.target.value)} className={field} />
        </div>
        <label className="block text-sm font-medium">
          Private note <span className="font-normal text-ink-3">(only teachers and the office see it)</span>
          <textarea rows={2} dir="auto" maxLength={5000} value={privateNotes} onChange={(event) => setPrivateNotes(event.target.value)} className={field} />
        </label>
        {assignment.maxAttempts > submission.attemptNumber && (
          <label className="flex items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={again} onChange={(event) => setAgain(event.target.checked)} className="h-4 w-4 accent-(--brand)" />
            Ask the student to hand it in again
          </label>
        )}
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button type="submit" disabled={working !== null} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">Save grade</button>
        </div>
      </form>
    </Dialog>
  );
}

function Submissions({ assignment, onClose, onGraded }: { assignment: IAssignment; onClose: () => void; onGraded: (message: string) => void }) {
  const { formatDateTime } = useI18n();
  const [items, setItems] = useState<IAssignmentSubmission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grading, setGrading] = useState<IAssignmentSubmission | null>(null);

  const load = useCallback(
    () => apiClient.get<IAssignmentSubmission[]>(`/assignments/${assignment._id}/submissions`),
    [assignment._id],
  );
  useEffect(() => {
    let active = true;
    load()
      .then((list) => active && setItems(list ?? []))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [load]);

  if (grading) {
    return (
      <Grading
        assignment={assignment}
        submission={grading}
        onClose={() => setGrading(null)}
        onSaved={async () => {
          setItems((await load()) ?? []);
          setGrading(null);
          onGraded('Grade saved.');
        }}
      />
    );
  }

  return (
    <Dialog title={assignment.title} onClose={onClose} wide>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !items ? (
        <div className="flex justify-center py-12"><ETALoader size="md" label="Loading" /></div>
      ) : items.length === 0 ? (
        <EmptyState title="Nobody has handed this in yet" />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold"><bdi>{item.studentName ?? 'Student'}</bdi></p>
                <p className="text-sm text-ink-2">
                  {formatDateTime(item.submittedAt)}{item.isLate && ', late'}{item.attemptNumber > 1 && `, attempt ${item.attemptNumber}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {isGraded(item) ? (
                  <span className="text-sm font-semibold tabular-nums">{item.score} / {assignment.totalMarks}</span>
                ) : (
                  <Status value="pending" text="Not graded" />
                )}
                <button type="button" onClick={() => setGrading(item)} className={secondary}>{isGraded(item) ? 'Change grade' : 'Grade'}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function Assignments({ office = false }: { office?: boolean }) {
  const { formatDateTime } = useI18n();
  const areas = useTeachingAreas(office);
  const [items, setItems] = useState<IAssignment[] | null>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [courseId, setCourseId] = useState('');
  const [editing, setEditing] = useState<IAssignment | 'new' | null>(null);
  const [grading, setGrading] = useState<IAssignment | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(async () => setItems((await apiClient.get<IAssignment[]>('/assignments')) ?? []), []);
  useEffect(() => {
    let active = true;
    apiClient
      .get<IAssignment[]>('/assignments')
      .then((list) => active && setItems(list ?? []))
      .catch((err: Error) => {
        if (!active) return;
        setItems([]);
        setNotice({ type: 'error', text: err.message });
      });
    return () => {
      active = false;
    };
  }, []);

  const done = async (message: string) => {
    setEditing(null);
    await load();
    setNotice({ type: 'success', text: message });
  };

  const item = editing === 'new' ? undefined : (editing ?? undefined);
  const fields: FormField[] = [
    { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 200 },
    { name: 'instructions', label: 'Instructions', type: 'textarea', required: true, minLength: 5, maxLength: 50000 },
    ...(item
      ? []
      : ([
          { name: 'courseId', label: 'Course', type: 'select', required: true, half: true, options: areas.courseOptions, resets: ['batchId'] },
          { name: 'batchId', label: 'Batch', type: 'select', required: true, half: true, options: (values) => areas.batchOptions(values.courseId) },
        ] satisfies FormField[])),
    { name: 'dueDate', label: 'Due', type: 'datetime-local', required: true, half: true },
    { name: 'submissionType', label: 'Students hand in', type: 'select', required: true, half: true, options: HAND_IN },
    { name: 'totalMarks', label: 'Marks', type: 'number', required: true, half: true, min: 1, max: 1000 },
    { name: 'maxAttempts', label: 'Times it can be handed in', type: 'number', required: true, half: true, min: 1, max: 20 },
    { name: 'allowLateSubmission', label: 'Accept late work', type: 'checkbox' },
    { name: 'latePenalty', label: 'Marks taken off late work, in percent', type: 'number', half: true, min: 0, max: 100, hint: 'Taken off in the gradebook. 0 means no penalty.' },
  ];
  const initial: FormValues = {
    title: item?.title ?? '',
    instructions: item?.instructions ?? '',
    courseId: areas.courses.length === 1 ? areas.courses[0]._id : '',
    batchId: '',
    dueDate: item ? toTimeInput(item.dueDate) : `${dateFromToday(7)}T23:59`,
    submissionType: item?.submissionType ?? SubmissionType.MIXED,
    totalMarks: String(item?.totalMarks ?? 100),
    maxAttempts: String(item?.maxAttempts ?? 1),
    allowLateSubmission: item?.allowLateSubmission ?? true,
    latePenalty: String(item?.latePenalty ?? 0),
  };

  const save = async (values: FormValues) => {
    const attempts = Number(values.maxAttempts);
    const body = {
      title: text(values.title),
      instructions: text(values.instructions),
      dueDate: new Date(text(values.dueDate)).toISOString(),
      submissionType: values.submissionType,
      totalMarks: Number(values.totalMarks),
      maxAttempts: attempts,
      resubmissionAllowed: attempts > 1,
      allowLateSubmission: values.allowLateSubmission === true,
      latePenalty: Number(values.latePenalty) || 0,
    };
    if (item) await apiClient.patch(`/assignments/${item._id}`, body);
    else await apiClient.post('/assignments', { ...body, courseId: values.courseId, batchId: values.batchId, status: AssignmentStatus.DRAFT });
    await done(item ? 'Assignment changed.' : 'Draft saved. Publish it when students should see it.');
  };

  const shown = (items ?? []).filter((entry) => !courseId || entry.courseId === courseId);

  return (
    <>
      <PageHeading title="Assignments" description="Set work for a batch, then grade what students hand in.">
        {areas.courses.length > 1 && (
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label="Course" className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-auto">
            <option value="">All courses</option>
            {areas.courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
        <button type="button" onClick={() => setEditing('new')} disabled={areas.batches.length === 0} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">
          New assignment
        </button>
      </PageHeading>
      {areas.error && <Notice type="error">{areas.error}</Notice>}
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : shown.length === 0 ? (
        <EmptyState
          title="No assignments yet"
          description={areas.ready && areas.batches.length === 0 ? 'A batch is needed first. The office sets up batches.' : undefined}
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {shown.map((entry) => (
            <li key={entry._id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-6 lg:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span dir="auto" className="font-semibold">{entry.title}</span>
                  {entry.status !== AssignmentStatus.PUBLISHED && <Status value={entry.status} />}
                </p>
                <p className="text-sm text-ink-2">
                  {areas.areaName(entry.courseId, entry.batchId)}
                  <span className="block">Due {formatDateTime(entry.dueDate)}, {entry.totalMarks} marks</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setEditing(entry)} className={quiet}>Edit</button>
                {entry.status === AssignmentStatus.DRAFT || entry.status === AssignmentStatus.SCHEDULED ? (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmation({
                        title: `Publish "${entry.title}"?`,
                        body: 'Students of the batch see it and are notified.',
                        confirmLabel: 'Publish',
                        onConfirm: async () => {
                          await apiClient.post(`/assignments/${entry._id}/publish`, {});
                          await done('Assignment published.');
                        },
                      })
                    }
                    className={secondary}
                  >
                    Publish
                  </button>
                ) : (
                  <button type="button" onClick={() => setGrading(entry)} className={secondary}>View submissions</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <RecordForm
          title={item ? 'Edit assignment' : 'New assignment'}
          fields={fields}
          initial={initial}
          submitLabel={item ? 'Save changes' : 'Save draft'}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}
      {grading && <Submissions assignment={grading} onClose={() => setGrading(null)} onGraded={(message) => setNotice({ type: 'success', text: message })} />}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}
