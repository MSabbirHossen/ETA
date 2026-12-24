"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CourseLevel, UserRole, type ICourse } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';

export default function CoursesPage() {
  const { t } = useI18n();
  const { activeRole } = useAuth();
  const [courses, setCourses] = useState<ICourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');

  useEffect(() => {
    let active = true;
    apiClient
      .get<ICourse[]>('/courses?limit=100', { requiresAuth: false })
      .then((list) => active && setCourses(list ?? []))
      .catch((err: Error) => {
        if (!active) return;
        setCourses([]);
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const levelName = (value?: string) =>
    value === CourseLevel.BEGINNER
      ? t('courses.beginner')
      : value === CourseLevel.INTERMEDIATE
        ? t('courses.intermediate')
        : value === CourseLevel.ADVANCED
          ? t('courses.advanced')
          : undefined;

  const term = search.trim().toLowerCase();
  const shown = (courses ?? []).filter(
    (course) =>
      (!level || course.level === level) &&
      (!term || `${course.title} ${course.code} ${course.description}`.toLowerCase().includes(term)),
  );
  const canApply = !activeRole || activeRole === UserRole.VISITOR || activeRole === UserRole.STUDENT;

  return (
    <Page>
      <PageHeading title={t('site.courses')} description={t('site.coursesText')}>
        {canApply && (
          <Link href="/admissions/apply" className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
            {t('site.applyForAdmission')}
          </Link>
        )}
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}

      {!courses ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : courses.length === 0 ? (
        !error && <p className="py-10 text-ink-2">{t('site.noCourses')}</p>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t('site.searchCourses')}
              placeholder={t('site.searchCourses')}
              className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
            />
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              aria-label={t('courses.allLevels')}
              className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
            >
              <option value="">{t('courses.allLevels')}</option>
              {[CourseLevel.BEGINNER, CourseLevel.INTERMEDIATE, CourseLevel.ADVANCED].map((value) => (
                <option key={value} value={value}>{levelName(value)}</option>
              ))}
            </select>
          </div>
          {shown.length === 0 ? (
            <EmptyState title={t('site.noMatch')} />
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {shown.map((course) => {
                const facts = [
                  levelName(course.level),
                  course.duration,
                  course.estimatedStudyHours && t('site.studyHours', { count: course.estimatedStudyHours }),
                ].filter(Boolean);
                return (
                  <li key={course._id} className="grid gap-x-10 gap-y-2 py-6 md:grid-cols-[1fr_14rem]">
                    <div>
                      <h2 dir="auto" className="text-lg font-semibold">{course.title}</h2>
                      <p dir="auto" className="mt-1 max-w-3xl text-ink-2">{course.description}</p>
                    </div>
                    <p className="text-sm text-ink-2 md:text-end">
                      <span className="bidi-ltr block font-medium text-ink">{course.code}</span>
                      {facts.map((fact) => (
                        <span key={String(fact)} className="me-3 inline-block md:me-0 md:block">{fact}</span>
                      ))}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}
