"use client";

import Link from 'next/link';
import { useI18n } from '../../i18n';
import { EmptyState } from '../ui/EmptyState';
import { ENROLMENT_KEYS } from '../../lib/labels';
import { Status } from '../ui/Status';
import type { MyCourse } from './useMyCourses';

export function CourseList({ items }: { items: MyCourse[] }) {
  const { t, formatDate } = useI18n();

  if (items.length === 0) {
    return (
      <EmptyState title={t('site.notEnrolled')} description={t('site.notEnrolledText')}>
        <Link href="/admissions/apply" className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
          {t('site.applyForAdmission')}
        </Link>
      </EmptyState>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {items.map(({ enrollment, course, batch }) => (
        <li key={enrollment._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
          <div className="min-w-0 flex-1">
            <h3 dir="auto" className="font-semibold">{course?.title ?? t('site.courses')}</h3>
            {batch && (
              <p className="text-sm text-ink-2">
                <bdi>{batch.batchName}</bdi>, {formatDate(batch.startDate)} – {formatDate(batch.endDate)}
              </p>
            )}
            {batch?.meetingSchedule && <p dir="auto" className="text-sm text-ink-2">{batch.meetingSchedule}</p>}
          </div>
          <div className="flex items-center justify-between gap-4">
            <Status value={enrollment.status} text={t(ENROLMENT_KEYS[enrollment.status])} />
            {course && (
              <Link
                href={`/student/courses/${enrollment.courseId}`}
                className="rounded-lg border border-line-strong px-3 py-2 text-sm font-semibold hover:bg-raised"
              >
                {t('site.openCourse')}
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
