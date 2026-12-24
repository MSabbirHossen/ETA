"use client";

import type { IClassSession } from '@eta/types';
import { useI18n } from '../../i18n';

const link = 'shrink-0 rounded-lg px-4 py-2 text-center text-sm font-semibold';

/** Classes with their time and the link that applies: join before the end, recording after it */
export function ClassList({ classes, now, courseTitle }: {
  classes: IClassSession[];
  now: number;
  courseTitle?: (courseId: string) => string | undefined;
}) {
  const { t, formatDate } = useI18n();
  const time = { hour: '2-digit', minute: '2-digit' } as const;

  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {classes.map((session) => {
        const ended = new Date(session.scheduledEnd).getTime() < now;
        return (
          <li key={session._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
            <div className="text-sm sm:w-44">
              <p className="font-semibold">
                {formatDate(session.scheduledStart, { weekday: 'short', month: 'short', day: 'numeric' })}
              </p>
              <p className="text-ink-2">
                {formatDate(session.scheduledStart, time)} – {formatDate(session.scheduledEnd, time)}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <h3 dir="auto" className="font-semibold">{session.title}</h3>
              {courseTitle && <p dir="auto" className="text-sm text-ink-2">{courseTitle(session.courseId)}</p>}
            </div>
            {!ended && session.meetingUrl && (
              <a href={session.meetingUrl} target="_blank" rel="noreferrer" className={`btn-brand-primary ${link}`}>
                {t('site.joinClass')}
              </a>
            )}
            {ended && session.recordingUrl && (
              <a href={session.recordingUrl} target="_blank" rel="noreferrer" className={`border border-line-strong hover:bg-raised ${link}`}>
                {t('site.watchRecording')}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
