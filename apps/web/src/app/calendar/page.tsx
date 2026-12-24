"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CalendarEventStatus,
  CalendarEventType,
  UserRole,
  type CalendarRangeResponse,
  type ICalendarEvent,
} from '@eta/types';
import { Page } from '../../components/layout/Page';
import type { Child } from '../../components/guardian/Children';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import type { SiteTranslations } from '../../i18n/dictionaries/site';
import { getIntlLocale } from '../../i18n/formatters';
import { apiClient } from '../../lib/api-client';

const TYPES: Record<CalendarEventType, { name: keyof SiteTranslations; tone: string }> = {
  [CalendarEventType.CLASS]: { name: 'eventClass', tone: 'bg-brand-soft text-accent' },
  [CalendarEventType.ASSIGNMENT_DUE]: { name: 'eventDue', tone: 'bg-warn-soft text-warn' },
  [CalendarEventType.QUIZ]: { name: 'eventQuiz', tone: 'bg-warn-soft text-warn' },
  [CalendarEventType.EXAM]: { name: 'eventExam', tone: 'bg-bad-soft text-bad' },
  [CalendarEventType.ANNOUNCEMENT]: { name: 'eventNotice', tone: 'bg-raised text-ink' },
  [CalendarEventType.ACADEMIC_DEADLINE]: { name: 'eventDeadline', tone: 'bg-bad-soft text-bad' },
  [CalendarEventType.HOLIDAY]: { name: 'eventHoliday', tone: 'bg-ok-soft text-ok' },
  [CalendarEventType.EVENT]: { name: 'eventOther', tone: 'bg-raised text-ink' },
};

/** The weeks of a month, from Sunday to Saturday */
function monthDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const cells = Math.ceil((first.getDay() + last.getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1 - first.getDay()));
}

function Calendar() {
  const { t, locale, formatDateTime } = useI18n();
  const { user, activeRole, status } = useAuth();
  // The month is chosen in the browser, whose date can differ from the server's
  const [month, setMonth] = useState<Date | null>(null);
  const [type, setType] = useState('');
  const [children, setChildren] = useState<Child['student'][]>([]);
  const [childId, setChildId] = useState('');
  const [events, setEvents] = useState<ICalendarEvent[]>([]);
  const [selected, setSelected] = useState<ICalendarEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isGuardian = activeRole === UserRole.GUARDIAN;

  useEffect(() => {
    const timer = setTimeout(() => setMonth(new Date()), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isGuardian) return;
    let active = true;
    apiClient
      .get<Child[]>('/guardians/my-students')
      .then((list) => active && setChildren((list ?? []).map((item) => item.student)))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [isGuardian]);

  const days = useMemo(() => (month ? monthDays(month) : []), [month]);
  const student = isGuardian ? childId || children[0]?._id : undefined;

  useEffect(() => {
    if (days.length === 0 || status === 'loading') return;
    let active = true;
    const end = new Date(days[days.length - 1]);
    end.setHours(23, 59, 59, 999);
    const params = new URLSearchParams({ from: days[0].toISOString(), to: end.toISOString() });
    if (type) params.set('eventType', type);
    if (student) params.set('studentId', student);
    apiClient
      .get<CalendarRangeResponse>(`/calendar?${params}`)
      .then((result) => {
        if (!active) return;
        setEvents(result?.events ?? []);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [days, type, student, status, user?._id]);

  if (!month) return null;

  const intl = getIntlLocale(locale);
  const format = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intl, options).format(date);
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const eventsOn = (day: Date) =>
    events
      .filter((event) => new Date(event.startAt).toDateString() === day.toDateString())
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const time = (event: ICalendarEvent) => (event.allDay ? '' : format(new Date(event.startAt), { hour: 'numeric', minute: '2-digit' }));
  const inMonth = days.filter((day) => day.getMonth() === month.getMonth());
  const busy = inMonth.filter((day) => eventsOn(day).length > 0);
  const today = new Date().toDateString();
  const step = 'rounded-lg border border-line-strong p-2 hover:bg-raised';
  const select = 'rounded-lg border border-line-strong bg-field px-3 py-2 text-sm';

  const chip = (event: ICalendarEvent) => (
    <button
      key={event.id}
      type="button"
      onClick={() => setSelected(event)}
      className={`block w-full truncate rounded px-1.5 py-1 text-start text-xs font-medium hover:underline ${TYPES[event.eventType]?.tone ?? ''} ${
        event.status === CalendarEventStatus.CANCELLED ? 'line-through opacity-70' : ''
      }`}
    >
      {time(event)} <bdi>{event.title}</bdi>
    </button>
  );

  return (
    <>
      <PageHeading title={t('site.calendar')} description={t('site.calendarText')}>
        {children.length > 1 && (
          <select value={student} onChange={(event) => setChildId(event.target.value)} aria-label={t('site.student')} className={select}>
            {children.map((child) => <option key={child._id} value={child._id}>{child.name}</option>)}
          </select>
        )}
        <select value={type} onChange={(event) => setType(event.target.value)} aria-label={t('site.everything')} className={select}>
          <option value="">{t('site.everything')}</option>
          {Object.entries(TYPES).map(([value, item]) => <option key={value} value={value}>{t(`site.${item.name}`)}</option>)}
        </select>
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold" aria-live="polite">{format(month, { month: 'long', year: 'numeric' })}</h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMonth(new Date())} className="rounded-lg border border-line-strong px-3 py-2 text-sm font-semibold hover:bg-raised">{t('site.today')}</button>
          <button type="button" onClick={() => move(-1)} aria-label={t('site.previousMonth')} className={step}><ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" /></button>
          <button type="button" onClick={() => move(1)} aria-label={t('site.nextMonth')} className={step}><ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" /></button>
        </div>
      </div>

      {/* Phones get a list, because a month does not fit in seven narrow columns */}
      <div className="md:hidden">
        {busy.length === 0 ? (
          <EmptyState title={t('site.nothingThisMonth')} />
        ) : (
          <ol className="divide-y divide-line border-y border-line">
            {busy.map((day) => (
              <li key={day.toISOString()} className="grid grid-cols-[4.5rem_1fr] gap-3 py-3">
                <p className={`text-sm ${day.toDateString() === today ? 'font-bold text-accent' : 'text-ink-2'}`}>
                  {format(day, { weekday: 'short', day: 'numeric' })}
                </p>
                <div className="space-y-1.5">
                  {eventsOn(day).map((event) => (
                    <button key={event.id} type="button" onClick={() => setSelected(event)} className="block w-full text-start">
                      <span dir="auto" className="block font-medium">{event.title}</span>
                      <span className="text-sm text-ink-2">
                        {[TYPES[event.eventType] && t(`site.${TYPES[event.eventType].name}`), time(event)].filter(Boolean).join(', ')}
                      </span>
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <table className="w-full table-fixed border-collapse max-md:hidden">
        <thead>
          <tr>
            {days.slice(0, 7).map((day) => (
              <th key={day.getDay()} scope="col" className="border border-line bg-raised px-2 py-2 text-sm font-semibold">{format(day, { weekday: 'short' })}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, week) => (
            <tr key={week}>
              {days.slice(week * 7, week * 7 + 7).map((day) => {
                const list = eventsOn(day);
                return (
                  <td key={day.toISOString()} className={`h-28 border border-line p-1.5 align-top ${day.getMonth() === month.getMonth() ? 'bg-surface' : 'text-ink-3'}`}>
                    <span className={`mb-1 inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm ${day.toDateString() === today ? 'bg-brand font-bold text-white' : ''}`}>
                      {format(day, { day: 'numeric' })}
                    </span>
                    <div className="max-h-28 space-y-1 overflow-y-auto">{list.map(chip)}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {selected && (
        <Dialog title={selected.title} onClose={() => setSelected(null)}>
          <div className="space-y-3">
            <p className="text-ink-2">
              {TYPES[selected.eventType] && t(`site.${TYPES[selected.eventType].name}`)}
              {selected.courseTitle && <>, <bdi>{selected.courseTitle}</bdi></>}
              <span className="block">{selected.allDay ? format(new Date(selected.startAt), { dateStyle: 'full' }) : formatDateTime(selected.startAt)}</span>
            </p>
            {selected.status === CalendarEventStatus.CANCELLED && <p className="font-semibold text-bad">{t('site.cancelled')}</p>}
            {selected.description && <p dir="auto" className="whitespace-pre-line">{selected.description}</p>}
            {selected.actionUrl && (activeRole === UserRole.STUDENT || !selected.actionUrl.startsWith('/student')) && (
              <Link href={selected.actionUrl} className="btn-brand-primary inline-block rounded-lg px-4 py-2 text-sm">{t('site.open')}</Link>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

export default function CalendarPage() {
  return (
    <Page>
      <Calendar />
    </Page>
  );
}
