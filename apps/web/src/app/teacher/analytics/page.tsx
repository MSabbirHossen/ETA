"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserRole, type ITeacherAnalytics } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { useTeachingAreas } from '../../../components/teaching/useTeachingAreas';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Figures } from '../../../components/ui/Figures';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const percent = (value: number | null) => (value === null ? null : `${Math.round(value)}%`);

function Reports() {
  const { formatDate } = useI18n();
  const areas = useTeachingAreas(false);
  const [courseId, setCourseId] = useState('');
  const [data, setData] = useState<ITeacherAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get<ITeacherAnalytics>(`/analytics/teacher${courseId ? `?courseId=${courseId}` : ''}`)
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

  return (
    <>
      <PageHeading title="Reports" description="How your batches are doing and who may need help.">
        {areas.courses.length > 1 && (
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} aria-label="Course" className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-auto">
            <option value="">All courses</option>
            {areas.courseOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}
      {!data ? (
        !error && <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : (
        <>
          <Figures
            items={[
              { name: 'Students', value: data.summary.totalStudents },
              { name: 'Attendance', value: percent(data.summary.classAttendanceRate) },
              { name: 'Assignments handed in', value: percent(data.summary.assignmentCompletionRate) },
              { name: 'Quiz average', value: percent(data.summary.averageQuizResult) },
            ]}
          />
          <section aria-labelledby="help-heading">
            <h2 id="help-heading" className="text-lg font-semibold">Students who may need help</h2>
            <p className="text-sm text-ink-2">Attendance below 75%, a quiz average below 60%, or two overdue assignments.</p>
            {data.strugglingStudents.length === 0 ? (
              <p className="mt-3">Nobody right now.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
                {data.strugglingStudents.map((student) => (
                  <li key={`${student.studentId}-${student.batchId}`} className="grid gap-1 px-4 py-3.5 sm:grid-cols-2 sm:gap-6 sm:px-5">
                    <p>
                      <bdi className="block font-semibold">{student.studentName}</bdi>
                      <span className="text-sm text-ink-2">{student.courseTitle}, {student.batchName}</span>
                    </p>
                    <ul className="text-sm">{student.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="grading-heading">
            <h2 id="grading-heading" className="text-lg font-semibold">Work to grade</h2>
            {data.ungradedWork.length === 0 ? (
              <p className="mt-3">Everything is graded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
                {data.ungradedWork.map((work) => (
                  <li key={work.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                    <p className="min-w-0">
                      <span dir="auto" className="block font-semibold">{work.title}</span>
                      <span className="text-sm text-ink-2"><bdi>{work.studentName}</bdi>, {work.batchName}, {formatDate(work.submittedAt)}</span>
                    </p>
                    <Link href={work.type === 'ASSIGNMENT' ? '/teacher/assignments' : '/teacher/quizzes'} className="shrink-0 rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised">
                      {work.type === 'ASSIGNMENT' ? 'Assignments' : 'Quizzes'}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="batches-heading">
            <h2 id="batches-heading" className="text-lg font-semibold">Batches</h2>
            {data.batchBreakdown.length === 0 ? (
              <EmptyState title="No batches yet" />
            ) : (
              <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full min-w-[36rem] text-start text-sm">
                  <thead className="bg-raised">
                    <tr>{['Batch', 'Students', 'Attendance', 'Assignments handed in'].map((name) => <th key={name} scope="col" className="px-4 py-2.5 text-start font-semibold">{name}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.batchBreakdown.map((batch) => (
                      <tr key={batch.batchId}>
                        <th scope="row" className="px-4 py-3 text-start font-medium">{batch.batchName}<span className="block font-normal text-ink-2">{batch.courseTitle}</span></th>
                        <td className="px-4 py-3 tabular-nums">{batch.studentCount}</td>
                        <td className="px-4 py-3 tabular-nums">{percent(batch.attendanceRate) ?? 'No data yet'}</td>
                        <td className="px-4 py-3 tabular-nums">{percent(batch.assignmentCompletionRate) ?? 'No data yet'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

export default function TeacherReportsPage() {
  return (
    <Page roles={[UserRole.TEACHER]}>
      <Reports />
    </Page>
  );
}
