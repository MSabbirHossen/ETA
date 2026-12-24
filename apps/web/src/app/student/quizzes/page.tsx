"use client";

import Link from 'next/link';
import type { IAssessment, IAssessmentAttempt, ICourse } from '@eta/types';
import { RecordPage } from '../../../components/records/RecordPage';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const load = async () => {
  const [quizzes, attempts, courses] = await Promise.all([
    apiClient.get<IAssessment[]>('/assessments'),
    apiClient.get<IAssessmentAttempt[]>('/assessments/attempts/me'),
    apiClient.get<ICourse[]>('/courses?mine=true'),
  ]);
  return { quizzes: quizzes ?? [], attempts: attempts ?? [], courses: courses ?? [], now: Date.now() };
};

function Result({ attempt }: { attempt: IAssessmentAttempt }) {
  const { t } = useI18n();
  if (attempt.status === 'IN_PROGRESS') return null;
  if (typeof attempt.percentage !== 'number') return <Status value="submitted" text={t('site.handedIn')} />;
  return (
    <Status
      value={attempt.isPassed ? 'passed' : 'failed'}
      text={`${attempt.isPassed ? t('site.passed') : t('site.notPassed')}: ${attempt.obtainedMarks} / ${attempt.totalMarks}`}
    />
  );
}

function QuizList({ quizzes, attempts, courses, now }: Awaited<ReturnType<typeof load>>) {
  const { t, formatDateTime } = useI18n();
  if (quizzes.length === 0) return <EmptyState title={t('site.noQuizzes')} />;

  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {quizzes.map((quiz) => {
        const mine = attempts.filter((attempt) => attempt.assessmentId === quiz.id);
        const running = mine.some((attempt) => attempt.status === 'IN_PROGRESS');
        const opens = new Date(quiz.opensAt).getTime();
        const closes = new Date(quiz.closesAt ?? quiz.dueAt).getTime();
        const open = (quiz.status === 'PUBLISHED' || quiz.status === 'LIVE') && now >= opens && now <= closes;
        const canStart = open && (running || mine.length < quiz.attemptsAllowed);
        return (
          <li key={quiz.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 dir="auto" className="font-semibold">{quiz.title}</h2>
              <p className="text-sm text-ink-2">
                <bdi>{courses.find((course) => course._id === quiz.courseId)?.title}</bdi>
                <span className="block">
                  {t('site.questionCount', { count: quiz.questions.length })}, {t('site.minutes', { count: quiz.durationMinutes })}
                </span>
                <span className="block">
                  {now < opens
                    ? t('site.opensOn', { date: formatDateTime(quiz.opensAt) })
                    : open
                      ? t('site.closesOn', { date: formatDateTime(closes) })
                      : t('site.closedNow')}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              {mine[0] && <Result attempt={mine[0]} />}
              {canStart && (
                <Link href={`/student/quizzes/${quiz.id}/take`} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
                  {running ? t('site.resumeQuiz') : mine.length > 0 ? t('site.startAgain') : t('site.startQuiz')}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function StudentQuizzesPage() {
  return (
    <RecordPage title="quizzes" description="quizzesText" load={load}>
      {(data) => <QuizList {...data} />}
    </RecordPage>
  );
}
