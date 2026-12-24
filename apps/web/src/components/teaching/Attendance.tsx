"use client";

import { useCallback, useEffect, useState } from 'react';
import { AttendanceStatus, type IAttendanceRosterResponse, type IAttendanceRosterStudent } from '@eta/types';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';
import { ETALoader } from '../brand/ETALoader';
import { ConfirmDialog, type Confirmation } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { RecordForm, text } from '../ui/RecordForm';
import { Status } from '../ui/Status';

interface SessionItem {
  _id: string;
  title: string;
  scheduledStart: string;
  courseTitle?: string;
  batchName?: string;
  teacherName?: string;
  attendanceStatus: 'NOT_STARTED' | 'OPEN' | 'FINALIZED';
  stats?: { totalMarked: number; present: number; absent: number; late: number };
}

type Marks = Record<string, { status: AttendanceStatus; note: string }>;

const CHOICES: Array<{ value: AttendanceStatus; label: string }> = [
  { value: AttendanceStatus.PRESENT, label: 'Present' },
  { value: AttendanceStatus.LATE, label: 'Late' },
  { value: AttendanceStatus.ABSENT, label: 'Absent' },
  { value: AttendanceStatus.EXCUSED, label: 'Excused' },
  { value: AttendanceStatus.LEAVE, label: 'On leave' },
];
const nameOf = (status?: AttendanceStatus | null) => CHOICES.find((choice) => choice.value === status)?.label ?? 'Not marked';
const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';

function Roster({ sessionId, canMark, onChanged, onBack }: {
  sessionId: string;
  canMark: boolean;
  onChanged: () => Promise<void>;
  onBack: () => void;
}) {
  const { formatDateTime } = useI18n();
  const [data, setData] = useState<IAttendanceRosterResponse | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [correcting, setCorrecting] = useState<IAttendanceRosterStudent | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const show = useCallback((roster: IAttendanceRosterResponse) => {
    setData(roster);
    setDirty(false);
    setMarks(
      Object.fromEntries(
        roster.roster.flatMap((item) => (item.status ? [[item.studentId, { status: item.status, note: item.note ?? '' }]] : [])),
      ),
    );
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get<IAttendanceRosterResponse>(`/attendance/sessions/${sessionId}/roster`)
      .then((roster) => active && show(roster))
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }));
    return () => {
      active = false;
    };
  }, [sessionId, show]);

  // Closing the tab must not lose marks that were not saved
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const back = <button type="button" onClick={onBack} className={secondary}>All classes</button>;
  if (!data) {
    return (
      <>
        {back}
        {notice ? <Notice type={notice.type}>{notice.text}</Notice> : <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>}
      </>
    );
  }

  const editable = canMark && !data.isFinalized;
  const mark = (studentId: string, change: Partial<Marks[string]>) => {
    setMarks((current) => ({
      ...current,
      [studentId]: { ...(current[studentId] ?? { status: AttendanceStatus.PRESENT, note: '' }), ...change },
    }));
    setDirty(true);
  };
  const saveMarks = () =>
    apiClient.patch<IAttendanceRosterResponse>(`/attendance/sessions/${sessionId}/records`, {
      records: Object.entries(marks).map(([studentId, value]) => ({ studentId, status: value.status, note: value.note.trim() || null })),
    });
  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      show(await saveMarks());
      await onChanged();
      setNotice({ type: 'success', text: 'Attendance saved.' });
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    }
    setSaving(false);
  };
  const unmarked = data.roster.filter((item) => !marks[item.studentId]).length;

  return (
    <>
      <PageHeading
        title={data.classSession.title}
        description={[data.classSession.courseTitle, data.classSession.batchName, formatDateTime(data.classSession.scheduledStart)].filter(Boolean).join(', ')}
      >
        {back}
        {editable && data.roster.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMarks((current) =>
                Object.fromEntries(
                  data.roster.map((item) => [item.studentId, current[item.studentId] ?? { status: AttendanceStatus.PRESENT, note: '' }]),
                ),
              );
              setDirty(true);
            }}
            disabled={unmarked === 0}
            className={secondary}
          >
            Mark the rest present
          </button>
        )}
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {data.roster.length === 0 ? (
        <EmptyState title="No students in this batch yet" />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {data.roster.map((student) => {
            const current = marks[student.studentId];
            return (
              <li key={student.studentId} className="grid gap-3 p-4 lg:grid-cols-[14rem_auto_1fr] lg:items-center lg:gap-6 lg:px-5">
                <p className="min-w-0">
                  <bdi className="block font-semibold">{student.studentName}</bdi>
                  <span className="block truncate text-sm text-ink-2">{student.studentEmail}</span>
                </p>
                {editable ? (
                  <>
                    <div role="radiogroup" aria-label={`Attendance of ${student.studentName}`} className="flex flex-wrap gap-1.5">
                      {CHOICES.map((choice) => (
                        <label
                          key={choice.value}
                          className="cursor-pointer rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium hover:bg-raised has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                        >
                          <input
                            type="radio"
                            name={`status-${student.studentId}`}
                            checked={current?.status === choice.value}
                            onChange={() => mark(student.studentId, { status: choice.value })}
                            className="sr-only"
                          />
                          {choice.label}
                        </label>
                      ))}
                    </div>
                    <input
                      dir="auto"
                      value={current?.note ?? ''}
                      disabled={!current}
                      onChange={(event) => mark(student.studentId, { note: event.target.value })}
                      aria-label={`Note about ${student.studentName}`}
                      placeholder="Note (optional)"
                      maxLength={500}
                      className="w-full rounded-lg border border-line-strong bg-field px-3 py-1.5 text-sm disabled:opacity-50"
                    />
                  </>
                ) : (
                  <>
                    <div><Status value={student.status} text={nameOf(student.status)} /></div>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span dir="auto" className="text-ink-2">{student.note}</span>
                      {canMark && student.recordId && (
                        <button type="button" onClick={() => setCorrecting(student)} className="rounded-lg px-2 py-1.5 font-semibold text-accent hover:bg-raised">
                          Correct
                        </button>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editable && data.roster.length > 0 && (
        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-4 py-4 sm:mx-0 sm:px-0">
          <p className="text-sm text-ink-2">{unmarked === 0 ? 'Everyone is marked' : `${unmarked} not marked`}{dirty && ', not saved'}</p>
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={saving || Object.keys(marks).length === 0} className={secondary}>Save</button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                setConfirmation({
                  title: 'Close attendance for this class?',
                  body: `${unmarked > 0 ? `${unmarked} students who are not marked are counted as absent. ` : ''}Later changes need a reason and are recorded.`,
                  confirmLabel: 'Save and close',
                  onConfirm: async () => {
                    if (Object.keys(marks).length > 0) await saveMarks();
                    show(await apiClient.post<IAttendanceRosterResponse>(`/attendance/sessions/${sessionId}/finalize`, { autoMarkAbsentForUnmarked: true }));
                    await onChanged();
                    setNotice({ type: 'success', text: 'Attendance closed.' });
                  },
                })
              }
              className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50"
            >
              Save and close
            </button>
          </div>
        </div>
      )}
      {correcting && (
        <RecordForm
          title={`Correct ${correcting.studentName}`}
          fields={[
            { name: 'status', label: 'Attendance', type: 'select', required: true, options: CHOICES },
            { name: 'reason', label: 'Reason', required: true, minLength: 3, maxLength: 500, hint: 'Kept with the record.' },
          ]}
          initial={{ status: correcting.status ?? AttendanceStatus.PRESENT, reason: '' }}
          submitLabel="Save correction"
          onClose={() => setCorrecting(null)}
          onSubmit={async (values) => {
            await apiClient.post(`/attendance/records/${correcting.recordId}/correct`, { status: values.status, reason: text(values.reason) });
            show(await apiClient.get<IAttendanceRosterResponse>(`/attendance/sessions/${sessionId}/roster`));
            setCorrecting(null);
            setNotice({ type: 'success', text: 'Correction saved.' });
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}

export function Attendance({ canMark }: { canMark: boolean }) {
  const { formatDateTime } = useI18n();
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setSessions((await apiClient.get<SessionItem[]>('/attendance/sessions')) ?? []);
    setNow(Date.now());
  }, []);
  useEffect(() => {
    let active = true;
    apiClient
      .get<SessionItem[]>('/attendance/sessions')
      .then((list) => {
        if (!active) return;
        setSessions(list ?? []);
        setNow(Date.now());
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  if (openId) return <Roster sessionId={openId} canMark={canMark} onChanged={load} onBack={() => setOpenId(null)} />;

  const term = search.trim().toLowerCase();
  const shown = (sessions ?? []).filter(
    (item) =>
      (!status || item.attendanceStatus === status) &&
      (!term || [item.title, item.courseTitle, item.batchName, item.teacherName].some((value) => value?.toLowerCase().includes(term))),
  );
  const filter = 'w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:w-auto';

  return (
    <>
      <PageHeading title="Attendance" description="Pick a class to see who was there or to mark it." />
      {error && <Notice type="error">{error}</Notice>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search classes" placeholder="Search class, course or teacher" className={`${filter} sm:min-w-72`} />
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status" className={filter}>
          <option value="">All classes</option>
          <option value="NOT_STARTED">Not started</option>
          <option value="OPEN">Open</option>
          <option value="FINALIZED">Closed</option>
        </select>
      </div>
      {!sessions && !error ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : shown.length === 0 ? (
        <EmptyState title={sessions?.length ? 'No class matches' : 'No classes yet'} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {shown.map((item) => {
            const future = Date.parse(item.scheduledStart) > now;
            return (
              <li key={item._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="font-semibold">{item.title}</p>
                  <p className="text-sm text-ink-2">
                    {[item.courseTitle, item.batchName, item.teacherName].filter(Boolean).join(', ')}
                    <span className="block">{formatDateTime(item.scheduledStart)}</span>
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4">
                  {item.stats && item.stats.totalMarked > 0 ? (
                    <span className="text-sm text-ink-2">{item.stats.present + item.stats.late} of {item.stats.totalMarked} came</span>
                  ) : (
                    <span className="text-sm text-ink-2">{future ? 'Upcoming' : label(item.attendanceStatus)}</span>
                  )}
                  <button type="button" onClick={() => setOpenId(item._id)} aria-label={`Attendance of ${item.title}`} className={secondary}>
                    {canMark && item.attendanceStatus !== 'FINALIZED' ? 'Mark' : 'View'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
