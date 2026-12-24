"use client";

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  UserRole,
  type IClassSession,
  type ICourse,
  type ILearningMaterial,
  type ILesson,
  type IModule,
  type ISubject,
} from '@eta/types';
import { ETALoader } from '../../../../components/brand/ETALoader';
import { Page } from '../../../../components/layout/Page';
import { ClassList } from '../../../../components/student/ClassList';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Notice } from '../../../../components/ui/Notice';
import { PageHeading } from '../../../../components/ui/PageHeading';
import { useI18n } from '../../../../i18n';
import { apiClient } from '../../../../lib/api-client';
import { label } from '../../../../lib/labels';
import { embedUrl } from '../../../../lib/video';

interface Room {
  course: ICourse;
  subjects: ISubject[];
  modules: IModule[];
  lessons: ILesson[];
  materials: ILearningMaterial[];
  classes: IClassSession[];
  now: number;
}

function CourseRoom({ courseId }: { courseId: string }) {
  const { t } = useI18n();
  const [room, setRoom] = useState<Room | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const query = `?courseId=${encodeURIComponent(courseId)}`;
    Promise.all([
      apiClient.get<ICourse>(`/courses/${encodeURIComponent(courseId)}`),
      apiClient.get<ISubject[]>(`/subjects${query}`),
      apiClient.get<IModule[]>(`/modules${query}`),
      apiClient.get<ILesson[]>(`/lessons${query}`),
      apiClient.get<ILearningMaterial[]>(`/materials${query}`),
      apiClient.get<IClassSession[]>(`/classes${query}`),
    ])
      .then(([course, subjects, modules, lessons, materials, classes]) => {
        if (!active) return;
        setRoom({
          course,
          subjects: subjects ?? [],
          modules: modules ?? [],
          lessons: [...(lessons ?? [])].sort((a, b) => a.sequenceOrder - b.sequenceOrder),
          materials: materials ?? [],
          classes: [...(classes ?? [])].sort(
            (a, b) => new Date(b.scheduledStart).getTime() - new Date(a.scheduledStart).getTime(),
          ),
          now: Date.now(),
        });
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [courseId]);

  if (error) return <Notice type="error">{error}</Notice>;
  if (!room) {
    return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  }

  const { course, subjects, modules, lessons, materials, classes, now } = room;
  const ordered = subjects.flatMap((subject) =>
    modules
      .filter((item) => item.subjectId === subject._id)
      .flatMap((item) => lessons.filter((lesson) => lesson.moduleId === item._id)),
  );
  const lesson = lessons.find((item) => item._id === lessonId) ?? ordered[0];
  const player = lesson?.videoUrl ? embedUrl(lesson.videoUrl) : null;
  const lessonMaterials = materials.filter((item) => !item.lessonId || item.lessonId === lesson?._id);

  return (
    <>
      <PageHeading title={course.title} description={course.description}>
        <Link href="/student/courses" className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised">
          {t('site.myCourses')}
        </Link>
      </PageHeading>

      {lessons.length === 0 ? (
        <EmptyState title={t('site.noLessons')} />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[19rem_1fr]">
          <nav aria-label={t('site.syllabus')} className="order-2 space-y-6 lg:order-1">
            <h2 className="text-lg font-semibold">{t('site.syllabus')}</h2>
            {subjects.map((subject) => (
              <section key={subject._id} className="space-y-3">
                <h3 dir="auto" className="font-semibold">{subject.title}</h3>
                {modules
                  .filter((item) => item.subjectId === subject._id)
                  .map((item) => (
                    <div key={item._id}>
                      <h4 dir="auto" className="text-sm text-ink-2">{item.title}</h4>
                      <ul className="mt-1">
                        {lessons
                          .filter((entry) => entry.moduleId === item._id)
                          .map((entry) => (
                            <li key={entry._id}>
                              <button
                                type="button"
                                dir="auto"
                                aria-current={entry._id === lesson?._id || undefined}
                                onClick={() => {
                                  setLessonId(entry._id);
                                  document.getElementById('lesson')?.scrollIntoView({ block: 'start' });
                                }}
                                className={`w-full rounded-lg px-3 py-2 text-start text-sm ${
                                  entry._id === lesson?._id
                                    ? 'bg-brand-soft font-semibold text-accent'
                                    : 'hover:bg-raised'
                                }`}
                              >
                                {entry.title}
                              </button>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
              </section>
            ))}
          </nav>

          <article id="lesson" className="order-1 min-w-0 scroll-mt-24 space-y-5 lg:order-2">
            {lesson ? (
              <>
                <header>
                  <h2 dir="auto" className="text-xl font-bold sm:text-2xl">{lesson.title}</h2>
                  {lesson.estimatedDurationMinutes && (
                    <p className="mt-1 text-sm text-ink-2">{t('site.minutes', { count: lesson.estimatedDurationMinutes })}</p>
                  )}
                </header>
                {player ? (
                  <iframe
                    key={player}
                    src={player}
                    title={lesson.title}
                    allow="fullscreen; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="aspect-video w-full rounded-xl border border-line bg-black"
                  />
                ) : (
                  lesson.videoUrl && (
                    <a href={lesson.videoUrl} target="_blank" rel="noreferrer" className="btn-brand-primary inline-block rounded-lg px-4 py-2 text-sm">
                      {t('site.watchVideo')}
                    </a>
                  )
                )}
                {lesson.description && <p dir="auto" className="max-w-prose text-ink-2">{lesson.description}</p>}
                {lesson.bodyContent && (
                  <div dir="auto" className="max-w-prose whitespace-pre-wrap leading-relaxed">{lesson.bodyContent}</div>
                )}
                {lessonMaterials.length > 0 && (
                  <section className="space-y-2 border-t border-line pt-5">
                    <h3 className="font-semibold">{t('site.materials')}</h3>
                    <ul className="space-y-1">
                      {lessonMaterials.map((item) => (
                        <li key={item._id}>
                          <a href={item.url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                            <bdi>{item.title}</bdi>
                          </a>
                          <span className="ms-2 text-sm text-ink-2">{label(item.type)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <p className="text-ink-2">{t('site.chooseLesson')}</p>
            )}
          </article>
        </div>
      )}

      {classes.length > 0 && (
        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">{t('site.classes')}</h2>
          <ClassList classes={classes} now={now} />
        </section>
      )}
    </>
  );
}

export default function CourseRoomPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  return (
    <Page roles={[UserRole.STUDENT, UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <CourseRoom courseId={courseId} />
    </Page>
  );
}
