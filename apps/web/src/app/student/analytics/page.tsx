"use client";

import { useEffect, useState } from 'react';
import { UserRole, type ICourse, type IStudentAnalytics } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

export default function StudentProgressPage() {
  const { t } = useI18n();
  return (
    <Page roles={[UserRole.STUDENT]}>
      <Progress title={t('site.progress')} />
    </Page>
  );
}

function Progress({ title }: { title: string }) {
  const { t, formatDate, formatNumber } = useI18n();
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [courseId, setCourseId] = useState('');
  const [data, setData] = useState<IStudentAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Without the list the page still works, only the course picker is missing
    apiClient.get<ICourse[]>('/courses?mine=true').then((list) => active && setCourses(list ?? [])).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get<IStudentAnalytics>(`/analytics/student/me${courseId ? `?courseId=${courseId}` : ''}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [courseId]);

  const percent = (value: number | null | undefined) => (typeof value === 'number' ? `${formatNumber(value)}%` : t('site.noMarksYet'));
  const busiest = Math.max(1, ...(data?.recentActivityTrend ?? []).map((day) => day.activityCount));

  return (
    <>
      <PageHeading title={title} description={t('site.progressText')}>
        {courses.length > 1 && (
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label={t('site.course')} className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm">
            <option value="">{t('site.allCourses')}</option>
            {courses.map((course) => <option key={course._id} value={course._id}>{course.title}</option>)}
          </select>
        )}
      </PageHeading>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !data ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[18rem_1fr]">
          <dl className="h-fit divide-y divide-line border-y border-line">
            {[
              [t('site.quizAverage'), percent(data.summary.assessmentScore)],
              [t('site.attended'), typeof data.summary.attendanceRate === 'number' ? percent(data.summary.attendanceRate) : t('site.noAttendance')],
              [t('site.coursesFinished'), `${data.summary.completedCourses} / ${data.summary.totalEnrolledCourses}`],
              [t('site.assignmentsOpen'), formatNumber(data.summary.pendingAssignments)],
              [t('site.quizzesOpen'), formatNumber(data.summary.upcomingAssessments)],
            ].map(([name, value]) => (
              <div key={name} className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm text-ink-2">{name}</dt>
                <dd className="text-end font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-10">
            <section className="space-y-4">
              <h2 className="text-lg font-semibold">{t('site.bySubject')}</h2>
              {data.subjectPerformance.length === 0 ? (
                <p className="text-sm text-ink-2">{t('site.noMarksYet')}</p>
              ) : (
                <ul className="space-y-4">
                  {data.subjectPerformance.map((subject) => (
                    <li key={subject.subjectId}>
                      <p className="flex justify-between gap-4">
                        <span dir="auto">{subject.subjectName}</span>
                        <span className="font-semibold tabular-nums">{percent(subject.totalAssessments > 0 ? subject.averageScorePercentage : null)}</span>
                      </p>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, subject.averageScorePercentage ?? 0)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2 className="text-lg font-semibold">{t('site.lastTwoWeeks')}</h2>
              <p className="text-sm text-ink-2">{t('site.lastTwoWeeksText')}</p>
              <ol className="mt-5 flex h-36 items-end gap-1 border-b border-line sm:gap-2">
                {data.recentActivityTrend.map((day) => (
                  <li key={day.date} className="flex h-full flex-1 flex-col justify-end text-center text-xs text-ink-2">
                    <span className="sr-only">{formatDate(day.date)}: </span>
                    {day.activityCount > 0 && formatNumber(day.activityCount)}
                    {day.activityCount > 0 && (
                      <span className="mt-1 block rounded-t bg-accent" style={{ height: `${(day.activityCount / busiest) * 80}%` }} />
                    )}
                  </li>
                ))}
              </ol>
              <p className="mt-1.5 flex justify-between text-xs text-ink-2">
                <span>{data.recentActivityTrend[0] && formatDate(data.recentActivityTrend[0].date)}</span>
                <span>{data.recentActivityTrend.length > 1 && formatDate(data.recentActivityTrend[data.recentActivityTrend.length - 1].date)}</span>
              </p>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
