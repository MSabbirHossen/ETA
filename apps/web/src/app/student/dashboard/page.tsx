"use client";

import { useEffect, useState } from 'react';
import { ClassStatus, UserRole, type IClassSession } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ClassList } from '../../../components/student/ClassList';
import { CourseList } from '../../../components/student/CourseList';
import { useMyCourses } from '../../../components/student/useMyCourses';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const SHOWN_CLASSES = 5;

function StudentHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { items, error } = useMyCourses();
  const [classes, setClasses] = useState<{ list: IClassSession[]; now: number } | null>(null);
  const [classError, setClassError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get<IClassSession[]>('/classes')
      .then((all) => {
        if (!active) return;
        const now = Date.now();
        const list = (all ?? [])
          .filter(
            (session) =>
              session.status !== ClassStatus.CANCELLED &&
              session.status !== ClassStatus.COMPLETED &&
              new Date(session.scheduledEnd).getTime() >= now,
          )
          .sort((a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime())
          .slice(0, SHOWN_CLASSES);
        setClasses({ list, now });
      })
      .catch((err: Error) => active && setClassError(err.message));
    return () => {
      active = false;
    };
  }, []);

  if (!items) {
    return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  }
  const problem = error ?? classError;

  return (
    <>
      <PageHeading title={t('site.hello', { name: user?.name ?? '' })} description={t('site.studentHomeText')} />
      {problem && <Notice type="error">{problem}</Notice>}
      {items.length > 0 && classes && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t('site.nextClasses')}</h2>
          {classes.list.length === 0 ? (
            <p className="text-sm text-ink-2">{t('site.noClasses')}</p>
          ) : (
            <ClassList
              classes={classes.list}
              now={classes.now}
              courseTitle={(id) => items.find((item) => item.course?._id === id)?.course?.title}
            />
          )}
        </section>
      )}
      {!error && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t('site.myCourses')}</h2>
          <CourseList items={items} />
        </section>
      )}
    </>
  );
}

export default function StudentDashboardPage() {
  return (
    <Page roles={[UserRole.STUDENT]}>
      <StudentHome />
    </Page>
  );
}
