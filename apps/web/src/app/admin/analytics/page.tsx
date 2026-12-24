"use client";

import { useEffect, useState } from 'react';
import { ReportFormat, ReportType, UserRole, type IAdminAnalytics, type IReportResult } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { DownloadButton } from '../../../components/ui/DownloadButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Figures } from '../../../components/ui/Figures';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useAuth } from '../../../context/AuthContext';
import { apiClient } from '../../../lib/api-client';
import { formatMoney } from '../../../lib/money';

const REPORTS: Array<{ value: ReportType; label: string }> = [
  { value: ReportType.ENROLLMENT, label: 'Enrolments' },
  { value: ReportType.ATTENDANCE, label: 'Attendance' },
  { value: ReportType.GRADES, label: 'Final grades' },
  { value: ReportType.ASSESSMENT_PERFORMANCE, label: 'Quiz results' },
  { value: ReportType.ASSIGNMENT_COMPLETION, label: 'Assignments' },
  { value: ReportType.TEACHER_WORKLOAD, label: 'Teacher workload' },
  { value: ReportType.CERTIFICATES, label: 'Certificates' },
  { value: ReportType.FINANCE, label: 'Payments' },
  { value: ReportType.ADMISSIONS, label: 'Applications' },
];
const PREVIEW_ROWS = 50;
const percent = (value: number | null) => (value === null ? null : `${Math.round(value)}%`);

function Overview() {
  const [data, setData] = useState<IAdminAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    apiClient
      .get<IAdminAnalytics>('/analytics/admin')
      .then((result) => active && setData(result))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  if (error) return <Notice type="error">{error}</Notice>;
  if (!data) return <div className="flex justify-center py-12"><ETALoader size="md" label="Loading" /></div>;
  const { summary } = data;
  return (
    <>
      <Figures
        items={[
          { name: 'Active students', value: summary.activeStudents, note: `${summary.totalStudents} in total` },
          { name: 'Current enrolments', value: summary.activeEnrollments, note: `${summary.totalEnrollments} in total` },
          { name: 'Attendance', value: percent(summary.overallAttendanceRate) },
          { name: 'Quiz pass rate', value: percent(summary.assessmentPassRate) },
          { name: 'Applications', value: summary.totalApplications, note: `${summary.enrolledApplications} enrolled` },
          { name: 'Certificates issued', value: summary.certificatesIssued },
          { name: 'Payments received', value: formatMoney(summary.grossRevenueMinor, summary.currency) },
          { name: 'After refunds', value: formatMoney(summary.netRevenueMinor, summary.currency) },
        ]}
      />
      {data.teacherActivity.length > 0 && (
        <section aria-labelledby="teachers-heading">
          <h2 id="teachers-heading" className="text-lg font-semibold">Teachers</h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-raised">
                <tr>{['Teacher', 'Classes', 'Attendance closed', 'Assignments', 'Work graded'].map((name) => <th key={name} scope="col" className="px-4 py-2.5 text-start font-semibold">{name}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.teacherActivity.map((teacher) => (
                  <tr key={teacher.teacherId}>
                    <th scope="row" className="px-4 py-3 text-start font-medium"><bdi>{teacher.teacherName}</bdi></th>
                    {[teacher.classesTaught, teacher.attendanceFinalized, teacher.assignmentsCreated, teacher.submissionsGraded].map((value, index) => (
                      <td key={index} className="px-4 py-3 tabular-nums">{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function ReportBuilder() {
  const [type, setType] = useState(ReportType.ENROLLMENT);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<{ query: string; data?: IReportResult; error?: string } | null>(null);
  const query = new URLSearchParams({ reportType: type, ...(from && { from }), ...(to && { to }) }).toString();

  useEffect(() => {
    let active = true;
    apiClient
      .get<IReportResult>(`/reports?${query}`)
      .then((data) => active && setResult({ query, data }))
      .catch((err: Error) => active && setResult({ query, error: err.message }));
    return () => {
      active = false;
    };
  }, [query]);

  const current = result?.query === query ? result : null;
  const field = 'mt-1 block rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal max-sm:w-full';
  const file = (format: ReportFormat) => `eta-${type.toLowerCase().replace(/_/g, '-')}.${format.toLowerCase()}`;
  const button = 'inline-flex items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';

  return (
    <section aria-labelledby="report-heading" className="space-y-4">
      <h2 id="report-heading" className="text-lg font-semibold">Lists to download</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium max-sm:w-full">
          Report
          <select value={type} onChange={(event) => setType(event.target.value as ReportType)} className={field}>
            {REPORTS.map((report) => <option key={report.value} value={report.value}>{report.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium max-sm:w-full">From<input type="date" max={to || undefined} value={from} onChange={(event) => setFrom(event.target.value)} className={field} /></label>
        <label className="text-sm font-medium max-sm:w-full">To<input type="date" min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} className={field} /></label>
        <DownloadButton key={`${query}-csv`} endpoint={`/reports/export?${query}&format=${ReportFormat.CSV}`} filename={file(ReportFormat.CSV)} className={button}>CSV for Excel</DownloadButton>
        <DownloadButton key={`${query}-pdf`} endpoint={`/reports/export?${query}&format=${ReportFormat.PDF}`} filename={file(ReportFormat.PDF)} className={button}>PDF</DownloadButton>
      </div>
      {!current ? (
        <div className="flex justify-center py-12"><ETALoader size="md" label="Loading" /></div>
      ) : current.error ? (
        <Notice type="error">{current.error}</Notice>
      ) : !current.data?.rows.length ? (
        <EmptyState title="Nothing in this period" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-sm">
              <thead className="bg-raised">
                <tr>{current.data.headers.map((name) => <th key={name} scope="col" className="whitespace-nowrap px-4 py-2.5 text-start font-semibold">{name}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {current.data.rows.slice(0, PREVIEW_ROWS).map((row, index) => (
                  <tr key={index}>
                    {current.data!.columns.map((column) => <td key={column} dir="auto" className="whitespace-nowrap px-4 py-2.5">{String(row[column] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {current.data.rows.length > PREVIEW_ROWS && (
            <p className="text-sm text-ink-2">The first {PREVIEW_ROWS} of {current.data.rows.length}. The download has all of them.</p>
          )}
        </>
      )}
    </section>
  );
}

function Reports() {
  const { activeRole } = useAuth();
  return (
    <>
      <PageHeading title="Reports" description="Figures of the whole academy and lists you can download." />
      {activeRole !== UserRole.STAFF && <Overview />}
      <ReportBuilder />
    </>
  );
}

export default function AdminReportsPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <Reports />
    </Page>
  );
}
