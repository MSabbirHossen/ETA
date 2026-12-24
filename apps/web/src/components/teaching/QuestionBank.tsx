"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { IAIGeneratedQuestion, IQuestion, QuestionDifficulty, QuestionType } from '@eta/types';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';
import { ETALoader } from '../brand/ETALoader';
import { ConfirmDialog, type Confirmation } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { useTeachingAreas } from './useTeachingAreas';

const TYPES: QuestionType[] = ['MCQ', 'MULTIPLE_SELECT', 'TRUE_FALSE', 'SHORT_ANSWER', 'ESSAY'];
const LEVELS: QuestionDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];

const field = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal';
const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';
const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';

interface Draft {
  id?: string;
  courseId: string;
  prompt: string;
  type: QuestionType;
  marks: string;
  difficulty: QuestionDifficulty;
  topic: string;
  explanation: string;
  options: Array<{ id: string; text: string; isCorrect: boolean }>;
  isTrue: boolean;
  modelAnswer: string;
}

const emptyDraft = (courseId: string): Draft => ({
  courseId,
  prompt: '',
  type: 'MCQ',
  marks: '1',
  difficulty: 'MEDIUM',
  topic: '',
  explanation: '',
  options: [
    { id: 'a', text: '', isCorrect: true },
    { id: 'b', text: '', isCorrect: false },
  ],
  isTrue: true,
  modelAnswer: '',
});

function toDraft(source: IQuestion | IAIGeneratedQuestion, courseId: string): Draft {
  const empty = emptyDraft(courseId);
  const answer = 'suggestedCorrectAnswer' in source ? source.suggestedCorrectAnswer : source.correctAnswer;
  return {
    ...empty,
    id: 'id' in source ? source.id : undefined,
    prompt: source.prompt,
    type: source.type,
    marks: String(source.marks || 1),
    difficulty: source.difficulty,
    topic: source.topic ?? '',
    explanation: source.explanation ?? '',
    options: source.options?.length
      ? source.options.map((option) => ({ id: option.id, text: option.text, isCorrect: option.isCorrect === true }))
      : empty.options,
    isTrue: String(answer) === 'true',
    modelAnswer: typeof answer === 'string' ? answer : '',
  };
}

function QuestionForm({ initial, courseName, courseOptions, onSaved, onClose }: {
  initial: Draft;
  courseName: string;
  courseOptions: Array<{ value: string; label: string }>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const choices = draft.type === 'MCQ' || draft.type === 'MULTIPLE_SELECT';

  const mark = (id: string, checked: boolean) =>
    set({
      options: draft.options.map((option) => ({
        ...option,
        isCorrect: option.id === id ? checked : draft.type === 'MCQ' ? false : option.isCorrect,
      })),
    });
  const changeType = (type: QuestionType) => {
    const first = draft.options.findIndex((option) => option.isCorrect);
    set({
      type,
      // One answer only: keep the first that was marked
      options: type === 'MCQ' ? draft.options.map((option, index) => ({ ...option, isCorrect: index === Math.max(0, first) })) : draft.options,
    });
  };
  const addOption = () => {
    const used = new Set(draft.options.map((option) => option.id));
    const id = 'abcdefgh'.split('').find((letter) => !used.has(letter)) ?? `option-${Date.now()}`;
    set({ options: [...draft.options, { id, text: '', isCorrect: false }] });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (choices && !draft.options.some((option) => option.isCorrect)) {
      setError('Mark the correct answer.');
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      prompt: draft.prompt.trim(),
      type: draft.type,
      marks: Number(draft.marks),
      difficulty: draft.difficulty,
      topic: draft.topic.trim(),
      explanation: draft.explanation.trim(),
      ...(choices
        ? { options: draft.options.map((option) => ({ ...option, text: option.text.trim() })) }
        : { correctAnswer: draft.type === 'TRUE_FALSE' ? draft.isTrue : draft.modelAnswer.trim() }),
    };
    try {
      if (draft.id) await apiClient.patch(`/questions/${draft.id}`, body);
      else await apiClient.post('/questions', { ...body, courseId: draft.courseId });
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog title={draft.id ? 'Edit question' : 'New question'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        {draft.id ? (
          <p className="text-sm text-ink-2">{courseName}</p>
        ) : (
          <label className="block text-sm font-medium">
            Course
            <select required value={draft.courseId} onChange={(event) => set({ courseId: event.target.value })} className={field}>
              <option value="">Choose</option>
              {courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        )}
        <label className="block text-sm font-medium">
          Question
          <textarea required rows={3} minLength={3} dir="auto" value={draft.prompt} onChange={(event) => set({ prompt: event.target.value })} className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-medium">
            Type
            <select value={draft.type} onChange={(event) => changeType(event.target.value as QuestionType)} className={field}>
              {TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Marks
            <input type="number" required min={0.5} step="0.5" value={draft.marks} onChange={(event) => set({ marks: event.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium">
            Difficulty
            <select value={draft.difficulty} onChange={(event) => set({ difficulty: event.target.value as QuestionDifficulty })} className={field}>
              {LEVELS.map((level) => <option key={level} value={level}>{label(level)}</option>)}
            </select>
          </label>
        </div>
        {choices && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{draft.type === 'MCQ' ? 'Answers. Mark the correct one.' : 'Answers. Mark every correct one.'}</legend>
            {draft.options.map((option, index) => (
              <div key={option.id} className="flex items-center gap-2">
                <input
                  type={draft.type === 'MCQ' ? 'radio' : 'checkbox'}
                  name="correct"
                  checked={option.isCorrect}
                  onChange={(event) => mark(option.id, event.target.checked)}
                  aria-label={`Answer ${index + 1} is correct`}
                  className="h-4 w-4 shrink-0 accent-(--brand)"
                />
                <input
                  required
                  dir="auto"
                  value={option.text}
                  onChange={(event) => set({ options: draft.options.map((entry) => (entry.id === option.id ? { ...entry, text: event.target.value } : entry)) })}
                  aria-label={`Answer ${index + 1}`}
                  className="min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
                />
                {draft.options.length > 2 && (
                  <button type="button" onClick={() => set({ options: draft.options.filter((entry) => entry.id !== option.id) })} aria-label={`Remove answer ${index + 1}`} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft">
                    Remove
                  </button>
                )}
              </div>
            ))}
            {draft.options.length < 8 && <button type="button" onClick={addOption} className={`-ms-2 ${quiet}`}>Add an answer</button>}
          </fieldset>
        )}
        {draft.type === 'TRUE_FALSE' && (
          <label className="block text-sm font-medium">
            Correct answer
            <select value={String(draft.isTrue)} onChange={(event) => set({ isTrue: event.target.value === 'true' })} className={`${field} sm:max-w-40`}>
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          </label>
        )}
        {(draft.type === 'SHORT_ANSWER' || draft.type === 'ESSAY') && (
          <label className="block text-sm font-medium">
            Model answer <span className="font-normal text-ink-3">(for whoever grades it)</span>
            <textarea rows={3} dir="auto" value={draft.modelAnswer} onChange={(event) => set({ modelAnswer: event.target.value })} className={field} />
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Topic <span className="font-normal text-ink-3">(optional)</span>
            <input dir="auto" value={draft.topic} onChange={(event) => set({ topic: event.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium">
            Explanation <span className="font-normal text-ink-3">(optional)</span>
            <input dir="auto" value={draft.explanation} onChange={(event) => set({ explanation: event.target.value })} className={field} />
          </label>
        </div>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button type="submit" disabled={saving} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">Save question</button>
        </div>
      </form>
    </Dialog>
  );
}

function Suggestions({ courseOptions, onPick, onClose }: {
  courseOptions: Array<{ value: string; label: string }>;
  onPick: (draft: Draft) => void;
  onClose: () => void;
}) {
  const [courseId, setCourseId] = useState(courseOptions[0]?.value ?? '');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState('3');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('MEDIUM');
  const [items, setItems] = useState<IAIGeneratedQuestion[] | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggest = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      setItems(
        await apiClient.post<IAIGeneratedQuestion[]>('/ai/questions/generate', {
          courseId,
          count: Number(count),
          difficulty,
          topic: topic.trim() || undefined,
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    }
    setWorking(false);
  };

  return (
    <Dialog title="Suggest questions" onClose={onClose} wide>
      <form onSubmit={suggest} className="grid gap-4 sm:grid-cols-2">
        <p className="text-sm text-ink-2 sm:col-span-2">
          The assistant writes questions from the course material. Nothing is saved until you check and save a question yourself.
        </p>
        <label className="block text-sm font-medium">
          Course
          <select required value={courseId} onChange={(event) => setCourseId(event.target.value)} className={field}>
            {courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Topic <span className="font-normal text-ink-3">(optional)</span>
          <input dir="auto" value={topic} onChange={(event) => setTopic(event.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium">
          How many
          <input type="number" min={1} max={10} required value={count} onChange={(event) => setCount(event.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Difficulty
          <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as QuestionDifficulty)} className={field}>
            {LEVELS.map((level) => <option key={level} value={level}>{label(level)}</option>)}
          </select>
        </label>
        <div className="flex justify-end sm:col-span-2">
          <button type="submit" disabled={working} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">
            {working ? 'Writing questions' : 'Suggest'}
          </button>
        </div>
      </form>
      {error && <div className="mt-4"><Notice type="error">{error}</Notice></div>}
      {items && (
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {items.map((item, index) => (
            <li key={index} className="flex items-start justify-between gap-4 py-3">
              <div className="min-w-0">
                <p dir="auto" className="font-medium">{item.prompt}</p>
                <p className="text-sm text-ink-2">{label(item.type)}</p>
              </div>
              <button type="button" onClick={() => onPick(toDraft(item, courseId))} className={secondary}>Check and save</button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function QuestionBank({ office }: { office: boolean }) {
  const areas = useTeachingAreas(office);
  const [items, setItems] = useState<IQuestion[] | null>(null);
  const [courseId, setCourseId] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (courseId) params.set('courseId', courseId);
    if (type) params.set('type', type);
    if (search.trim()) params.set('search', search.trim());
    return apiClient.get<IQuestion[]>(`/questions?${params}`).then((list) => list ?? []);
  }, [courseId, type, search]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      load()
        .then((list) => active && setItems(list))
        .catch((err: Error) => {
          if (!active) return;
          setItems([]);
          setNotice({ type: 'error', text: err.message });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [load]);

  const saved = async (message: string) => {
    setDraft(null);
    setItems(await load());
    setNotice({ type: 'success', text: message });
  };
  const courseName = (id: string) => areas.courses.find((course) => course._id === id)?.title ?? '';
  const filter = 'w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-auto';

  return (
    <>
      <PageHeading title="Question bank" description="Questions you can reuse in any quiz of the course.">
        <button type="button" onClick={() => setSuggesting(true)} disabled={areas.courses.length === 0} className={secondary}>Suggest questions</button>
        <button type="button" onClick={() => setDraft(emptyDraft(courseId || areas.courses[0]?._id || ''))} disabled={areas.courses.length === 0} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">
          New question
        </button>
      </PageHeading>
      {areas.error && <Notice type="error">{areas.error}</Notice>}
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search questions" placeholder="Search questions" className={`${filter} sm:min-w-72`} />
        <select value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label="Course" className={filter}>
          <option value="">All courses</option>
          {areas.courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Type" className={filter}>
          <option value="">All types</option>
          {TYPES.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </select>
      </div>
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : items.length === 0 ? (
        <EmptyState title={search || type || courseId ? 'No question matches' : 'No questions yet'} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-6 sm:px-5">
              <div className="min-w-0 flex-1">
                <p dir="auto" className="font-medium">{item.prompt}</p>
                <p className="mt-0.5 text-sm text-ink-2">
                  {[label(item.type), `${item.marks} ${item.marks === 1 ? 'mark' : 'marks'}`, label(item.difficulty), item.topic, courseName(item.courseId)].filter(Boolean).join(', ')}
                </p>
              </div>
              <div className="-mx-2 flex gap-1 sm:mx-0">
                <button type="button" onClick={() => setDraft(toDraft(item, item.courseId))} className={quiet}>Edit</button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmation({
                      title: 'Remove this question?',
                      body: 'It leaves the bank. Quizzes that already use it keep it.',
                      confirmLabel: 'Remove',
                      destructive: true,
                      onConfirm: async () => {
                        await apiClient.patch(`/questions/${item.id}`, { status: 'ARCHIVED' });
                        await saved('Question removed.');
                      },
                    })
                  }
                  className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {suggesting && (
        <Suggestions
          courseOptions={areas.courseOptions}
          onClose={() => setSuggesting(false)}
          onPick={(next) => {
            setSuggesting(false);
            setDraft(next);
          }}
        />
      )}
      {draft && (
        <QuestionForm
          initial={draft}
          courseName={courseName(draft.courseId)}
          courseOptions={areas.courseOptions}
          onSaved={() => saved('Question saved.')}
          onClose={() => setDraft(null)}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}
