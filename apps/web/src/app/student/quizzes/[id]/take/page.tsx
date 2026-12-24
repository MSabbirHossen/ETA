"use client";

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  UserRole,
  type IAssessment,
  type IAssessmentAttempt,
  type ISafeAssessmentAttemptView,
  type ISafeQuestion,
} from '@eta/types';
import { ProtectedRoute } from '../../../../../components/auth/ProtectedRoute';
import { ETALoader } from '../../../../../components/brand/ETALoader';
import { MessageScreen, primaryAction, secondaryAction } from '../../../../../components/layout/MessageScreen';
import { Dialog } from '../../../../../components/ui/Dialog';
import { Notice } from '../../../../../components/ui/Notice';
import { useI18n } from '../../../../../i18n';
import { apiClient } from '../../../../../lib/api-client';

interface Answer {
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  booleanAnswer?: boolean;
  textAnswer?: string;
}

const isAnswered = (answer?: Answer) =>
  Boolean(answer && (answer.selectedOptionId || answer.selectedOptionIds?.length || answer.booleanAnswer !== undefined || answer.textAnswer?.trim()));

function clock(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, '0'));
  const hours = Math.floor(seconds / 3600);
  return hours ? `${hours}:${parts.join(':')}` : parts.join(':');
}

function QuestionInput({ question, answer, onChange }: { question: ISafeQuestion; answer: Answer; onChange: (answer: Answer) => void }) {
  const { t } = useI18n();
  const choice = 'flex cursor-pointer items-start gap-3 rounded-lg border border-line-strong p-4 hover:bg-raised has-checked:border-accent has-checked:bg-brand-soft';
  const mark = 'mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)]';

  if (question.type === 'SHORT_ANSWER' || question.type === 'ESSAY') {
    return (
      <textarea
        rows={question.type === 'ESSAY' ? 10 : 3}
        dir="auto"
        aria-label={t('site.yourAnswer')}
        value={answer.textAnswer ?? ''}
        onChange={(event) => onChange({ textAnswer: event.target.value })}
        className="w-full rounded-lg border border-line-strong bg-field p-4 text-base"
      />
    );
  }

  const several = question.type === 'MULTIPLE_SELECT';
  const options =
    question.type === 'TRUE_FALSE'
      ? [
          { id: 'true', text: t('site.trueWord') },
          { id: 'false', text: t('site.falseWord') },
        ]
      : (question.options ?? []);
  const picked =
    question.type === 'TRUE_FALSE'
      ? answer.booleanAnswer === undefined ? [] : [String(answer.booleanAnswer)]
      : several
        ? (answer.selectedOptionIds ?? [])
        : answer.selectedOptionId ? [answer.selectedOptionId] : [];

  const pick = (id: string, checked: boolean) => {
    if (question.type === 'TRUE_FALSE') onChange({ booleanAnswer: id === 'true' });
    else if (several) onChange({ selectedOptionIds: checked ? [...picked, id] : picked.filter((item) => item !== id) });
    else onChange({ selectedOptionId: id });
  };

  return (
    <div className="space-y-2.5">
      {several && <p className="text-sm text-ink-2">{t('site.chooseAll')}</p>}
      {options.map((option) => (
        <label key={option.id} className={choice}>
          <input
            type={several ? 'checkbox' : 'radio'}
            name={question.id}
            checked={picked.includes(option.id)}
            onChange={(event) => pick(option.id, event.target.checked)}
            className={mark}
          />
          <span dir="auto" className="min-w-0 flex-1">{option.text}</span>
        </label>
      ))}
    </div>
  );
}

function Taking({ view, onDone }: { view: ISafeAssessmentAttemptView; onDone: (attempt: IAssessmentAttempt | null) => void }) {
  const { t } = useI18n();
  const { attempt, assessment, questions } = view;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(attempt.answers.map(({ questionId, selectedOptionId, selectedOptionIds, booleanAnswer, textAnswer }) => [
      questionId,
      { selectedOptionId, selectedOptionIds, booleanAnswer, textAnswer },
    ])),
  );
  const [current, setCurrent] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  // Answers that the server does not have yet
  const unsaved = useRef(new Map<string, Answer>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finished = useRef(false);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const batch = [...unsaved.current];
    if (batch.length === 0) return;
    setSaveState('saving');
    try {
      await apiClient.post(`/assessments/attempts/${attempt.id}/answers`, {
        answers: batch.map(([questionId, answer]) => ({ questionId, ...answer })),
      });
      // Keep anything that changed while the request was on its way
      for (const [id, answer] of batch) if (unsaved.current.get(id) === answer) unsaved.current.delete(id);
      setSaveState(unsaved.current.size ? 'saving' : 'saved');
    } catch (err) {
      setSaveState('error');
      throw err;
    }
  }, [attempt.id]);

  const change = (question: ISafeQuestion, answer: Answer) => {
    setAnswers((all) => ({ ...all, [question.id]: answer }));
    unsaved.current.set(question.id, answer);
    setSaveState('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save().catch(() => undefined), answer.textAnswer === undefined ? 0 : 800);
  };

  const submit = useCallback(async (timeUp: boolean) => {
    if (finished.current) return;
    finished.current = true;
    setSubmitting(true);
    setError(null);
    try {
      // When the time is up the server may refuse late answers, but the attempt must still be closed
      await save().catch((err) => {
        if (!timeUp) throw err;
      });
      onDone(await apiClient.post<IAssessmentAttempt>(`/assessments/attempts/${attempt.id}/submit`));
    } catch (err) {
      if (timeUp) {
        onDone(null);
        return;
      }
      finished.current = false;
      setSubmitting(false);
      setConfirming(false);
      setError((err as Error).message);
    }
  }, [attempt.id, onDone, save]);

  useEffect(() => {
    const ahead = view.serverTime ? Date.now() - new Date(view.serverTime).getTime() : 0;
    const end = new Date(attempt.expiresAt).getTime() + ahead;
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) void submit(true);
    };
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [attempt.expiresAt, submit, view.serverTime]);

  // Try again when a save failed, and warn before leaving with unsaved answers
  useEffect(() => {
    const retry = setInterval(() => {
      if (unsaved.current.size && !finished.current) save().catch(() => undefined);
    }, 10_000);
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current.size) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      clearInterval(retry);
      clearTimeout(timer.current);
      window.removeEventListener('beforeunload', warn);
    };
  }, [save]);

  const question = questions[current];
  const answered = questions.filter((item) => isAnswered(answers[item.id])).length;
  const secondary = 'rounded-lg border border-line-strong px-5 py-2.5 font-semibold hover:bg-raised disabled:opacity-40';

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <h1 dir="auto" className="min-w-0 truncate font-semibold">{assessment.title}</h1>
          <p className="flex shrink-0 items-center gap-4 text-sm">
            <span className="text-ink-2 max-sm:hidden" aria-live="polite">
              {saveState === 'saving' ? t('site.saving') : saveState === 'saved' ? t('site.saved') : ''}
            </span>
            {secondsLeft !== null && (
              <span role="timer" aria-label={t('site.timeLeft')} className={`text-lg font-bold tabular-nums ${secondsLeft < 300 ? 'text-bad' : ''}`}>
                {clock(secondsLeft)}
              </span>
            )}
          </p>
        </div>
      </header>

      <main id="content" className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6">
        {saveState === 'error' && <Notice type="error">{t('site.notSaved')}</Notice>}
        {error && <Notice type="error">{error}</Notice>}
        <nav aria-label={t('site.questionCount', { count: questions.length })} className="flex flex-wrap gap-1.5">
          {questions.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrent(index)}
              aria-current={index === current ? 'step' : undefined}
              aria-label={t('site.questionOf', { current: index + 1, total: questions.length })}
              className={`h-10 w-10 rounded-lg border text-sm font-semibold ${
                index === current
                  ? 'border-brand bg-brand text-white'
                  : isAnswered(answers[item.id])
                    ? 'border-ok-line bg-ok-soft text-ok'
                    : 'border-line-strong text-ink-2 hover:bg-raised'
              }`}
            >
              {index + 1}
            </button>
          ))}
        </nav>

        {question && (
          <section key={question.id} className="space-y-5">
            <div>
              <p className="flex justify-between gap-4 text-sm text-ink-2">
                <span>{t('site.questionOf', { current: current + 1, total: questions.length })}</span>
                <span>{t('site.maxMarks', { count: question.marks })}</span>
              </p>
              <h2 dir="auto" className="mt-2 whitespace-pre-line text-xl font-semibold leading-relaxed">{question.prompt}</h2>
            </div>
            <QuestionInput question={question} answer={answers[question.id] ?? {}} onChange={(answer) => change(question, answer)} />
          </section>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
          <button type="button" className={secondary} disabled={current === 0} onClick={() => setCurrent(current - 1)}>
            {t('site.previous')}
          </button>
          <span className="text-center text-sm text-ink-2">{t('site.answeredCount', { count: answered, total: questions.length })}</span>
          {current < questions.length - 1 ? (
            <button type="button" className="btn-brand-primary rounded-lg px-5 py-2.5" onClick={() => setCurrent(current + 1)}>
              {t('site.next')}
            </button>
          ) : (
            <button type="button" className="btn-brand-primary rounded-lg px-5 py-2.5" onClick={() => setConfirming(true)}>
              {t('site.finish')}
            </button>
          )}
        </div>
      </main>

      {confirming && (
        <Dialog title={t('site.finishTitle')} onClose={() => setConfirming(false)}>
          <p>{t('site.answeredCount', { count: answered, total: questions.length })}</p>
          <p className="mt-1 text-sm text-ink-2">{t('site.finishText')}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={secondary} disabled={submitting} onClick={() => setConfirming(false)}>{t('site.keepWorking')}</button>
            <button type="button" className="btn-brand-primary rounded-lg px-5 py-2.5 disabled:opacity-50" disabled={submitting} onClick={() => submit(false)}>
              {t('site.finish')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Quiz({ id }: { id: string }) {
  const { t } = useI18n();
  const [quiz, setQuiz] = useState<IAssessment | null>(null);
  const [view, setView] = useState<ISafeAssessmentAttemptView | null>(null);
  const [result, setResult] = useState<{ attempt: IAssessmentAttempt | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get<IAssessment>(`/assessments/${id}`)
      .then((data) => active && setQuiz(data))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [id]);

  const done = useCallback((attempt: IAssessmentAttempt | null) => {
    setResult({ attempt });
    setView(null);
  }, []);

  const back = (style: string) => <Link href="/student/quizzes" className={style}>{t('site.quizzes')}</Link>;

  if (error) return <MessageScreen title={t('site.quizMissing')} text={error}>{back(primaryAction)}</MessageScreen>;
  if (view) return <Taking view={view} onDone={done} />;
  if (result) {
    const { attempt } = result;
    return (
      <MessageScreen
        title={t('site.quizDone')}
        text={
          typeof attempt?.percentage === 'number' ? (
            <>
              <span className="block text-2xl font-bold tabular-nums text-ink">{attempt.obtainedMarks} / {attempt.totalMarks}</span>
              <span className={attempt.isPassed ? 'text-ok' : 'text-bad'}>{attempt.isPassed ? t('site.passed') : t('site.notPassed')}</span>
            </>
          ) : attempt?.status === 'UNDER_REVIEW' ? t('site.resultReview') : t('site.resultLater')
        }
      >
        {back(primaryAction)}
      </MessageScreen>
    );
  }
  if (!quiz) return <div className="flex min-h-screen items-center justify-center bg-canvas"><ETALoader size="md" label={t('common.loading')} /></div>;

  const start = async () => {
    setStarting(true);
    try {
      setView(await apiClient.post<ISafeAssessmentAttemptView>(`/assessments/${id}/attempts/start`));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <MessageScreen
      title={quiz.title}
      text={
        <div className="space-y-3">
          <p>{t('site.questionCount', { count: quiz.questions.length })}, {t('site.maxMarks', { count: quiz.totalMarks })}</p>
          {quiz.instructions && <p dir="auto" className="whitespace-pre-line">{quiz.instructions}</p>}
          <p>{t('site.startRules', { minutes: quiz.durationMinutes })}</p>
          {quiz.negativeMarking && Boolean(quiz.negativeMarksPerQuestion) && (
            <p>{t('site.penaltyRule', { count: quiz.negativeMarksPerQuestion ?? 0 })}</p>
          )}
        </div>
      }
    >
      <button type="button" className={primaryAction} disabled={starting} onClick={start}>{t('site.startQuiz')}</button>
      {back(secondaryAction)}
    </MessageScreen>
  );
}

export default function TakeQuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <ProtectedRoute allowedRoles={[UserRole.STUDENT]}>
      <Quiz id={id} />
    </ProtectedRoute>
  );
}
