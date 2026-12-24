"use client";

import type { IStudentGradeResult } from '@eta/types';
import { useI18n } from '../../i18n';
import { EmptyState } from '../ui/EmptyState';
import { Status } from '../ui/Status';

/** The API may send the linked record in place of its ID */
const linked = (value: unknown) =>
  (value && typeof value === 'object' ? value : {}) as { title?: string; batchName?: string };

export function GradeRecords({ grades }: { grades: IStudentGradeResult[] }) {
  const { t } = useI18n();
  if (grades.length === 0) return <EmptyState title={t('site.noGrades')} />;

  return (
    <div className="space-y-5">
      {grades.map((grade) => (
        <article key={grade._id ?? `${grade.courseId}`} className="rounded-xl border border-line bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 sm:px-5">
            <div className="min-w-0">
              <h2 dir="auto" className="text-lg font-semibold">{linked(grade.courseId).title ?? t('site.course')}</h2>
              <p dir="auto" className="text-sm text-ink-2">{linked(grade.batchId).batchName}</p>
            </div>
            <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between">
              <Status value={grade.isPassed ? 'passed' : 'failed'} text={grade.isPassed ? t('site.passed') : t('site.notPassed')} />
              <p className="text-end tabular-nums">
                <span className="block text-2xl font-bold leading-tight">{grade.letterGrade}</span>
                <span className="text-sm text-ink-2">{grade.finalPercentage}%</span>
              </p>
            </div>
          </header>
          {grade.categoryContributions.map((category) => (
            <section key={category.categoryId} className="border-t border-line p-4 sm:px-5">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span dir="auto" className="font-semibold">
                  {category.categoryName}
                  <span className="ms-2 text-sm font-normal text-ink-2">{t('site.partOfGrade', { count: category.weight })}</span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{category.categoryPercentage}%</span>
              </h3>
              <ul className="mt-2 space-y-1 text-sm text-ink-2">
                {category.itemScores.map((item, index) => (
                  <li key={index} className="flex justify-between gap-6">
                    <span dir="auto" className="min-w-0">
                      {item.sourceTitle}
                      {item.isLate && <span className="ms-2 text-warn">{t('status.late')}</span>}
                      {item.isDropped && <span className="ms-2 text-ink-3">{t('site.notCounted')}</span>}
                    </span>
                    <span className="bidi-ltr shrink-0 tabular-nums">{item.obtainedMarks} / {item.maxMarks}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {grade.teacherFeedback && (
            <p dir="auto" className="border-t border-line p-4 text-sm sm:px-5">
              <span className="font-semibold">{t('site.teacherNote')}: </span>
              {grade.teacherFeedback}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
