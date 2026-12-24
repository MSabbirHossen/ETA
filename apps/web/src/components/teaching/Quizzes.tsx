"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type {
  AssessmentType,
  IAssessment,
  IAssessmentAttempt,
  IAttemptAnswer,
  IQuestion,
  ResultReleasePolicy,
} from '@eta/types';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';
import { ETALoader } from '../brand/ETALoader';
import { ConfirmDialog, type Confirmation } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { dateFromToday, toTimeInput } from '../ui/RecordForm';
import { Status } from '../ui/Status';
import { useTeachingAreas } from './useTeachingAreas';

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal';
const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';
const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';

const RELEASE: Array<{ value: ResultReleasePolicy; label: string }> = [
  { value: 'IMMEDIATE', label: 'As soon as it is graded' },
  { value: 'AFTER_CLOSE', label: 'After the quiz closes' },
  { value: 'MANUAL', label: 'After I check each attempt' },
];

const isDraft = (quiz: IAssessment) => quiz.status === 'DRAFT' || quiz.status === 'SCHEDULED';

function answerText(question: IQuestion | undefined, answer: IAttemptAnswer) {
  if (typeof answer.booleanAnswer === 'boolean') return answer.booleanAnswer ? 'True' : 'False';
  const ids = answer.selectedOptionIds?.length ? answer.selectedOptionIds : answer.selectedOptionId ? [answer.selectedOptionId] : [];
  if (ids.length) return ids.map((id) => question?.options?.find((option) => option.id === id)?.text ?? id).join(', ');
  return answer.textAnswer ?? '';
}

function rightAnswer(question?: IQuestion) {
  if (!question) return '';
  if (question.options?.length) return question.options.filter((option) => option.isCorrect).map((option) => option.text).join(', ');
  if (question.type === 'TRUE_FALSE') return String(question.correctAnswer) === 'true' ? 'True' : 'False';
  return typeof question.correctAnswer === 'string' ? question.correctAnswer : '';
}

function Grading({ quiz, attempt, questions, onClose, onSaved }: {
  quiz: IAssessment;
  attempt: IAssessmentAttempt;
  questions: IQuestion[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(attempt.answers.map((answer) => [answer.questionId, String(answer.obtainedMarks ?? 0)])),
  );
  const [feedback, setFeedback] = useState(attempt.feedback ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = Object.values(marks).reduce((sum, value) => sum + (Number(value) || 0), 0);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiClient.post(`/assessments/attempts/${attempt.id}/review`, {
        reviews: Object.entries(marks).map(([questionId, value]) => ({ questionId, obtainedMarks: Math.max(0, Number(value) || 0) })),
        overallFeedback: feedback.trim() || undefined,
      });
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog title={`${attempt.studentName ?? 'Student'}, attempt ${attempt.attemptNumber}`} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5">
        {attempt.answers.length === 0 && <p className="text-sm text-ink-2">The student did not answer any question.</p>}
        <ol className="space-y-5">
          {quiz.questions.map((config, index) => {
            const answer = attempt.answers.find((item) => item.questionId === config.questionId);
            const question = questions.find((item) => item.id === config.questionId);
            const expected = rightAnswer(question);
            return (
              <li key={config.questionId} className="border-b border-line pb-5">
                <p dir="auto" className="font-medium">{index + 1}. {question?.prompt ?? 'This question is no longer in the bank'}</p>
                {answer ? (
                  <>
                    <p dir="auto" className="mt-2 whitespace-pre-line rounded-lg bg-raised p-3 text-sm">{answerText(question, answer) || 'No answer'}</p>
                    {expected && <p dir="auto" className="mt-1.5 text-sm text-ink-2">Expected: {expected}</p>}
                    <label className="mt-2 flex items-center gap-2 text-sm font-medium">
                      Marks
                      <input
                        type="number"
                        min={Math.min(0, answer.obtainedMarks ?? 0)}
                        max={config.marks}
                        step="any"
                        required
                        value={marks[config.questionId] ?? '0'}
                        onChange={(event) => setMarks((current) => ({ ...current, [config.questionId]: event.target.value }))}
                        className="w-24 rounded-lg border border-line-strong bg-field px-3 py-1.5 font-normal"
                      />
                      of {config.marks}
                    </label>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-ink-2">No answer, 0 of {config.marks}</p>
                )}
              </li>
            );
          })}
        </ol>
        <label className="block text-sm font-medium">
          Feedback for the student <span className="font-normal text-ink-3">(optional)</span>
          <textarea rows={3} dir="auto" value={feedback} onChange={(event) => setFeedback(event.target.value)} className={field} />
        </label>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold tabular-nums">Total {total} / {attempt.totalMarks}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={secondary}>Cancel</button>
            {attempt.answers.length > 0 && (
              <button type="submit" disabled={saving} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">Save marks</button>
            )}
          </div>
        </div>
      </form>
    </Dialog>
  );
}

function Attempts({ quiz, questions, onClose }: { quiz: IAssessment; questions: IQuestion[]; onClose: () => void }) {
  const { formatDateTime } = useI18n();
  const [items, setItems] = useState<IAssessmentAttempt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grading, setGrading] = useState<IAssessmentAttempt | null>(null);

  const load = useCallback(
    () => apiClient.get<IAssessmentAttempt[]>(`/assessments/${quiz.id}/attempts`).then((list) => list ?? []),
    [quiz.id],
  );
  useEffect(() => {
    let active = true;
    load()
      .then((list) => active && setItems(list))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [load]);

  if (grading) {
    return (
      <Grading
        quiz={quiz}
        attempt={grading}
        questions={questions}
        onClose={() => setGrading(null)}
        onSaved={async () => {
          setItems(await load());
          setGrading(null);
        }}
      />
    );
  }
  return (
    <Dialog title={quiz.title} onClose={onClose} wide>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !items ? (
        <div className="flex justify-center py-12"><ETALoader size="md" label="Loading" /></div>
      ) : items.length === 0 ? (
        <EmptyState title="Nobody has taken this quiz yet" />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => {
            const graded = item.gradingStatus !== 'PENDING' && typeof item.percentage === 'number';
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold"><bdi>{item.studentName ?? 'Student'}</bdi></p>
                  <p className="text-sm text-ink-2">
                    {item.submittedAt ? formatDateTime(item.submittedAt) : `Started ${formatDateTime(item.startedAt)}`}
                    {item.attemptNumber > 1 && `, attempt ${item.attemptNumber}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {item.status === 'IN_PROGRESS' ? (
                    <Status value="in_progress" text="Still working" />
                  ) : graded ? (
                    <Status value={item.isPassed ? 'passed' : 'failed'} text={`${item.obtainedMarks} / ${item.totalMarks}`} />
                  ) : (
                    <Status value="pending" text="Not graded" />
                  )}
                  {item.status !== 'IN_PROGRESS' && (
                    <button type="button" onClick={() => setGrading(item)} className={secondary}>{graded ? 'Check' : 'Grade'}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}

function QuizForm({ quiz, questions, areas, onSaved, onClose }: {
  quiz?: IAssessment;
  questions: IQuestion[];
  areas: ReturnType<typeof useTeachingAreas>;
  onSaved: (message: string) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    title: quiz?.title ?? '',
    instructions: quiz?.instructions ?? '',
    assessmentType: (quiz?.assessmentType ?? 'QUIZ') as AssessmentType,
    courseId: quiz?.courseId ?? (areas.courses.length === 1 ? areas.courses[0]._id : ''),
    batchId: quiz?.batchId ?? '',
    opensAt: quiz ? toTimeInput(quiz.opensAt) : toTimeInput(new Date()),
    dueAt: quiz ? toTimeInput(quiz.dueAt) : `${dateFromToday(7)}T23:59`,
    durationMinutes: String(quiz?.durationMinutes ?? 30),
    passMark: String(quiz?.passMark ?? 50),
    attemptsAllowed: String(quiz?.attemptsAllowed ?? 1),
    negativeMarks: String(quiz?.negativeMarking ? (quiz.negativeMarksPerQuestion ?? 0) : 0),
    resultReleasePolicy: (quiz?.resultReleasePolicy ?? 'IMMEDIATE') as ResultReleasePolicy,
    shuffle: quiz ? quiz.shuffleQuestions || quiz.shuffleOptions : false,
  });
  const [picked, setPicked] = useState<string[]>(quiz?.questions.map((item) => item.questionId) ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }));
  const canPick = !quiz || isDraft(quiz);
  const available = questions.filter((item) => item.courseId === form.courseId && (item.status !== 'ARCHIVED' || picked.includes(item.id)));
  const total = available.filter((item) => picked.includes(item.id)).reduce((sum, item) => sum + item.marks, 0);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (canPick && picked.length === 0) {
      setError('Choose at least one question.');
      return;
    }
    setSaving(true);
    setError(null);
    const negative = Number(form.negativeMarks) || 0;
    const body = {
      title: form.title.trim(),
      instructions: form.instructions.trim(),
      assessmentType: form.assessmentType,
      opensAt: new Date(form.opensAt).toISOString(),
      dueAt: new Date(form.dueAt).toISOString(),
      durationMinutes: Number(form.durationMinutes),
      passMark: Number(form.passMark),
      attemptsAllowed: Number(form.attemptsAllowed),
      negativeMarking: negative > 0,
      negativeMarksPerQuestion: negative,
      resultReleasePolicy: form.resultReleasePolicy,
      shuffleQuestions: form.shuffle,
      shuffleOptions: form.shuffle,
      ...(canPick && { questions: picked.map((questionId, index) => ({ questionId, order: index + 1 })) }),
    };
    try {
      if (quiz) await apiClient.patch(`/assessments/${quiz.id}`, body);
      else await apiClient.post('/assessments', { ...body, courseId: form.courseId, batchId: form.batchId });
      await onSaved(quiz ? 'Quiz changed.' : 'Draft saved. Publish it when students should see it.');
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog title={quiz ? 'Edit quiz' : 'New quiz'} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium sm:col-span-2">
          Title
          <input required minLength={3} maxLength={200} dir="auto" value={form.title} onChange={(event) => set({ title: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium sm:col-span-2">
          Instructions <span className="font-normal text-ink-3">(optional)</span>
          <textarea rows={2} dir="auto" value={form.instructions} onChange={(event) => set({ instructions: event.target.value })} className={field} />
        </label>
        {quiz ? (
          <p className="text-sm text-ink-2 sm:col-span-2">{areas.areaName(quiz.courseId, quiz.batchId)}</p>
        ) : (
          <>
            <label className="block text-sm font-medium">
              Course
              <select
                required
                value={form.courseId}
                onChange={(event) => {
                  set({ courseId: event.target.value, batchId: '' });
                  setPicked([]);
                }}
                className={field}
              >
                <option value="">Choose</option>
                {areas.courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Batch
              <select required value={form.batchId} onChange={(event) => set({ batchId: event.target.value })} className={field}>
                <option value="">Choose</option>
                {areas.batchOptions(form.courseId).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          </>
        )}
        <label className="block text-sm font-medium">
          Opens
          <input type="datetime-local" required value={form.opensAt} onChange={(event) => set({ opensAt: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Closes
          <input type="datetime-local" required min={form.opensAt} value={form.dueAt} onChange={(event) => set({ dueAt: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Minutes allowed
          <input type="number" required min={1} value={form.durationMinutes} onChange={(event) => set({ durationMinutes: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Pass mark, in percent
          <input type="number" required min={0} max={100} value={form.passMark} onChange={(event) => set({ passMark: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Attempts
          <input type="number" required min={1} value={form.attemptsAllowed} onChange={(event) => set({ attemptsAllowed: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Marks lost per wrong answer
          <input type="number" min={0} step="0.25" value={form.negativeMarks} onChange={(event) => set({ negativeMarks: event.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Kind
          <select value={form.assessmentType} onChange={(event) => set({ assessmentType: event.target.value as AssessmentType })} className={field}>
            {(['QUIZ', 'EXAM', 'PRACTICE', 'CHECKPOINT'] as const).map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Students see the result
          <select value={form.resultReleasePolicy} onChange={(event) => set({ resultReleasePolicy: event.target.value as ResultReleasePolicy })} className={field}>
            {RELEASE.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2.5 text-sm font-medium sm:col-span-2">
          <input type="checkbox" checked={form.shuffle} onChange={(event) => set({ shuffle: event.target.checked })} className="h-4 w-4 accent-(--brand)" />
          Show questions and answers in a different order to each student
        </label>
        {canPick && (
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">Questions</legend>
            {!form.courseId ? (
              <p className="mt-1 text-sm text-ink-2">Choose a course to see its questions.</p>
            ) : available.length === 0 ? (
              <p className="mt-1 text-sm text-ink-2">
                This course has no questions yet. <Link href="/teacher/question-bank" className="font-semibold text-accent hover:underline">Add some in the question bank</Link>
              </p>
            ) : (
              <>
                <ul className="mt-1 max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line-strong">
                  {available.map((item) => (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm hover:bg-raised">
                        <input
                          type="checkbox"
                          checked={picked.includes(item.id)}
                          onChange={(event) => setPicked((ids) => (event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id)))}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-(--brand)"
                        />
                        <span dir="auto" className="min-w-0 flex-1">{item.prompt}</span>
                        <span className="shrink-0 text-ink-2">{item.marks}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-sm text-ink-2">{picked.length} chosen, {total} marks</p>
              </>
            )}
          </fieldset>
        )}
        {error && <div className="sm:col-span-2"><Notice type="error">{error}</Notice></div>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button type="submit" disabled={saving} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">{quiz ? 'Save changes' : 'Save draft'}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function Quizzes({ office = false }: { office?: boolean }) {
  const { formatDateTime } = useI18n();
  const areas = useTeachingAreas(office);
  const [items, setItems] = useState<IAssessment[] | null>(null);
  const [questions, setQuestions] = useState<IQuestion[]>([]);
  const [courseId, setCourseId] = useState('');
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<IAssessment | 'new' | null>(null);
  const [viewing, setViewing] = useState<IAssessment | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(() => apiClient.get<IAssessment[]>('/assessments').then((list) => list ?? []), []);
  useEffect(() => {
    let active = true;
    Promise.all([load(), apiClient.get<IQuestion[]>('/questions')])
      .then(([quizzes, bank]) => {
        if (!active) return;
        setItems(quizzes);
        setQuestions(bank ?? []);
      })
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
    setEditing(null);
    setItems(await load());
    setNotice({ type: 'success', text: message });
  };
  const shown = (items ?? []).filter((item) => !courseId || item.courseId === courseId);

  return (
    <>
      <PageHeading title="Quizzes" description="Build a quiz from the question bank, publish it and check the answers.">
        {areas.courses.length > 1 && (
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label="Course" className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-auto">
            <option value="">All courses</option>
            {areas.courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
        <Link href="/teacher/question-bank" className={secondary}>Question bank</Link>
        <button type="button" onClick={() => setEditing('new')} disabled={areas.batches.length === 0} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">New quiz</button>
      </PageHeading>
      {areas.error && <Notice type="error">{areas.error}</Notice>}
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : shown.length === 0 ? (
        <EmptyState title="No quizzes yet" />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {shown.map((quiz) => (
            <li key={quiz.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-6 lg:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span dir="auto" className="font-semibold">{quiz.title}</span>
                  {quiz.status !== 'PUBLISHED' && <Status value={quiz.status} />}
                </p>
                <p className="text-sm text-ink-2">
                  {areas.areaName(quiz.courseId, quiz.batchId)}
                  <span className="block">
                    {formatDateTime(quiz.opensAt)} to {formatDateTime(quiz.dueAt)}, {quiz.questions.length} questions, {quiz.durationMinutes} minutes
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setEditing(quiz)} className={quiet}>Edit</button>
                {isDraft(quiz) ? (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmation({
                        title: `Publish "${quiz.title}"?`,
                        body: 'Students of the batch see it and are notified. The questions cannot change once a student has started.',
                        confirmLabel: 'Publish',
                        onConfirm: async () => {
                          await apiClient.post(`/assessments/${quiz.id}/publish`);
                          await done('Quiz published.');
                        },
                      })
                    }
                    className={secondary}
                  >
                    Publish
                  </button>
                ) : (
                  <button type="button" onClick={() => setViewing(quiz)} className={secondary}>View attempts</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <QuizForm quiz={editing === 'new' ? undefined : editing} questions={questions} areas={areas} onSaved={done} onClose={() => setEditing(null)} />
      )}
      {viewing && <Attempts quiz={viewing} questions={questions} onClose={() => setViewing(null)} />}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}
