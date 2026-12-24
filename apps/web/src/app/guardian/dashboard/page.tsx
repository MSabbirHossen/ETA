"use client";

import { useCallback } from 'react';
import { UserRole, type IStudentGradeResult } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Children, type Child } from '../../../components/guardian/Children';
import { Page } from '../../../components/layout/Page';
import { AttendanceRecords, type AttendanceData } from '../../../components/records/AttendanceRecords';
import { GradeRecords } from '../../../components/records/GradeRecords';
import { useRecords } from '../../../components/records/useRecords';
import { Notice } from '../../../components/ui/Notice';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import { ApiClientError, apiClient } from '../../../lib/api-client';

/** Null until the academy releases the result */
const releasedGrade = (path: string) =>
  apiClient.get<IStudentGradeResult | null>(path).catch((err) => {
    if (err instanceof ApiClientError && (err.statusCode === 403 || err.statusCode === 404)) return null;
    throw err;
  });

function ChildRecords({ child }: { child: Child }) {
  const { t } = useI18n();
  const load = useCallback(
    async (studentId: string) => {
      const [attendance, ...grades] = await Promise.all([
        apiClient.get<AttendanceData>(`/attendance/student/${studentId}`),
        ...child.enrollments
          .filter((item) => item.courseId?._id && item.batchId?._id)
          .map((item) =>
            releasedGrade(`/gradebooks/${item.courseId?._id}/${item.batchId?._id}/students/${studentId}`).then(
              (grade) =>
                grade && ({ ...grade, courseId: item.courseId, batchId: item.batchId } as unknown as IStudentGradeResult),
            ),
          ),
      ]);
      return { attendance, grades: grades.filter((grade): grade is IStudentGradeResult => grade !== null) };
    },
    [child],
  );
  const { data, error } = useRecords(child.student._id, load);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h3 className="text-lg font-semibold">{t('site.courses')}</h3>
        {child.enrollments.length === 0 ? (
          <p className="text-sm text-ink-2">{t('site.notEnrolled')}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {child.enrollments.map((item) => (
              <li key={item._id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <p>
                  <span dir="auto" className="block font-semibold">{item.courseId?.title}</span>
                  <span dir="auto" className="text-sm text-ink-2">{item.batchId?.batchName}</span>
                </p>
                <Status value={item.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !data ? (
        <div className="flex justify-center py-12"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : (
        <>
          <section className="space-y-3">
            <h3 className="text-lg font-semibold">{t('site.grades')}</h3>
            <GradeRecords grades={data.grades} />
          </section>
          <section className="space-y-3">
            <h3 className="text-lg font-semibold">{t('site.attendance')}</h3>
            <AttendanceRecords records={data.attendance.records ?? []} summary={data.attendance.summary} />
          </section>
        </>
      )}
    </div>
  );
}

export default function GuardianDashboardPage() {
  return (
    <Page roles={[UserRole.GUARDIAN]}>
      <Children title="guardianHome" description="guardianHomeText">{(child) => <ChildRecords child={child} />}</Children>
    </Page>
  );
}
