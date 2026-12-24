"use client";

import Link from 'next/link';
import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Teaching } from '../../../components/teaching/Teaching';
import { useI18n } from '../../../i18n';
import type { SiteTranslations } from '../../../i18n/dictionaries/site';

const TASKS: { label: keyof SiteTranslations; href: string }[] = [
  { label: 'attendance', href: '/teacher/attendance' },
  { label: 'assignments', href: '/teacher/assignments' },
  { label: 'quizzes', href: '/teacher/quizzes' },
  { label: 'gradebook', href: '/teacher/gradebook' },
];

export default function TeacherDashboardPage() {
  const { t } = useI18n();
  return (
    <Page roles={[UserRole.TEACHER]}>
      <Teaching title="Your classes" description="Classes, lessons and materials of the batches you teach." />
      <nav aria-label="Teaching tasks" className="flex flex-wrap gap-2 border-t border-line pt-6">
        {TASKS.map((task) => (
          <Link
            key={task.href}
            href={task.href}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised"
          >
            {t(`site.${task.label}`)}
          </Link>
        ))}
      </nav>
    </Page>
  );
}
