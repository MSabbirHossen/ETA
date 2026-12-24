"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AdmissionStatus, InvoiceStatus, UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { getNavigation } from '../../../components/layout/navigation';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

interface Task {
  text: string;
  count: number;
  href: string;
}

const LIMIT = 100;
const size = (list: unknown[] | null) => list?.length ?? 0;

/** What waits for the office. Each part loads on its own, so one failure does not hide the rest. */
async function loadTasks(): Promise<{ tasks: Task[]; failed: boolean }> {
  const today = new Date().toDateString();
  const sources: Array<Promise<Task>> = [
    apiClient.get<unknown[]>(`/admissions?status=${AdmissionStatus.SUBMITTED}&limit=${LIMIT}`).then((list) => ({
      text: 'New applications to read',
      count: size(list),
      href: '/admin/admissions',
    })),
    apiClient.get<unknown[]>(`/admissions?status=${AdmissionStatus.APPROVED}&limit=${LIMIT}`).then((list) => ({
      text: 'Accepted applicants to enrol',
      count: size(list),
      href: '/admin/admissions',
    })),
    apiClient.get<Array<{ verified?: boolean; status: string }>>(`/guardians/links?limit=${LIMIT}`).then((list) => ({
      text: 'Guardian requests to check',
      count: (list ?? []).filter((link) => link.status.toUpperCase() === 'PENDING').length,
      href: '/admin/guardians',
    })),
    apiClient.get<unknown[]>(`/finance/invoices?status=${InvoiceStatus.OVERDUE}&limit=${LIMIT}`).then((list) => ({
      text: 'Overdue invoices',
      count: size(list),
      href: '/admin/finance',
    })),
    apiClient.get<Array<{ scheduledStart: string }>>('/attendance/sessions').then((list) => ({
      text: 'Classes today',
      count: (list ?? []).filter((item) => new Date(item.scheduledStart).toDateString() === today).length,
      href: '/admin/attendance',
    })),
  ];
  const results = await Promise.allSettled(sources);
  return {
    tasks: results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
    failed: results.some((result) => result.status === 'rejected'),
  };
}

function Dashboard() {
  const { t } = useI18n();
  const { activeRole } = useAuth();
  const [data, setData] = useState<{ tasks: Task[]; failed: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    loadTasks().then((result) => active && setData(result));
    return () => {
      active = false;
    };
  }, []);

  const navigation = getNavigation(activeRole);
  const pages = [...navigation.main, ...navigation.more].filter((link) => link.href.startsWith('/admin/') && link.href !== '/admin/dashboard');

  return (
    <>
      <PageHeading title="Office" description="What needs attention today." />
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface" aria-busy={!data}>
        {data ? (
          data.tasks.map((task) => (
            <li key={task.text}>
              <Link href={task.href} className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-raised sm:px-5">
                <span className={task.count > 0 ? 'font-semibold' : 'text-ink-2'}>{task.text}</span>
                <span className={`tabular-nums ${task.count > 0 ? 'text-xl font-bold text-accent' : 'text-ink-3'}`}>
                  {task.count >= LIMIT ? `${LIMIT}+` : task.count}
                </span>
              </Link>
            </li>
          ))
        ) : (
          <li className="px-4 py-3.5 text-ink-2 sm:px-5">{t('common.loading')}</li>
        )}
      </ul>
      {data?.failed && <p className="text-sm text-bad">Some of this could not be loaded. Reload the page to try again.</p>}
      <section aria-labelledby="pages-heading">
        <h2 id="pages-heading" className="text-lg font-semibold">All office pages</h2>
        <ul className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
          {pages.map((link) => (
            <li key={link.href} className="border-b border-line">
              <Link href={link.href} className="block py-2.5 font-medium hover:text-accent hover:underline">{t(`site.${link.label}`)}</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function AdminDashboardPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <Dashboard />
    </Page>
  );
}
