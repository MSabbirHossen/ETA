"use client";

import { AttendanceStatus, type IAttendanceRecord, type IAttendanceSummary } from '@eta/types';
import { useI18n } from '../../i18n';
import { EmptyState } from '../ui/EmptyState';
import { Status } from '../ui/Status';

export interface AttendanceData {
  records: IAttendanceRecord[];
  summary: IAttendanceSummary | null;
}

export function AttendanceRecords({ records, summary }: AttendanceData) {
  const { t, formatDate, formatNumber } = useI18n();
  if (records.length === 0 || !summary) return <EmptyState title={t('site.noAttendance')} />;

  const names: Record<AttendanceStatus, string> = {
    [AttendanceStatus.PRESENT]: t('status.present'),
    [AttendanceStatus.LATE]: t('status.late'),
    [AttendanceStatus.ABSENT]: t('status.absent'),
    [AttendanceStatus.EXCUSED]: t('status.excused'),
    [AttendanceStatus.LEAVE]: t('site.onLeave'),
  };
  const counts = [
    [names[AttendanceStatus.PRESENT], summary.presentCount],
    [names[AttendanceStatus.LATE], summary.lateCount],
    [names[AttendanceStatus.ABSENT], summary.absentCount],
    [names[AttendanceStatus.EXCUSED], summary.excusedCount],
    [names[AttendanceStatus.LEAVE], summary.leaveCount],
  ] as const;

  return (
    <div className="space-y-6">
      <dl className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <dt className="text-sm text-ink-2">{t('site.attended')}</dt>
          <dd className="text-3xl font-bold tabular-nums">{formatNumber(summary.attendancePercentage)}%</dd>
        </div>
        {counts.map(([name, count]) => (
          <div key={name}>
            <dt className="text-sm text-ink-2">{name}</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatNumber(count)}</dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {records.map((record) => (
          <li key={record._id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <p dir="auto" className="font-semibold">{record.classTitle ?? record.courseTitle ?? t('site.classes')}</p>
              <p className="text-sm text-ink-2">
                <bdi>{record.courseTitle}</bdi>
                {record.note && <>, <bdi>{record.note}</bdi></>}
              </p>
            </div>
            <p className="text-sm text-ink-2">{formatDate(record.markedAt)}</p>
            <Status
              value={record.status}
              text={names[record.status] + (record.corrections?.length ? ` (${t('site.corrected')})` : '')}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
