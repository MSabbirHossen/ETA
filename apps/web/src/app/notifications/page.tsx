"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { NotificationPriority, UserRole, type INotification } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';

const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-raised';

function Notifications() {
  const { t, formatDateTime } = useI18n();
  const [items, setItems] = useState<INotification[] | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get<{ notifications: INotification[] }>(`/notifications?limit=50${unreadOnly ? '&unreadOnly=true' : ''}`)
      .then((result) => {
        if (!active) return;
        setItems(result.notifications ?? []);
        setError(null);
      })
      .catch((err: Error) => {
        if (!active) return;
        setItems([]);
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [unreadOnly]);

  const run = useCallback(async (request: Promise<unknown>, apply: (list: INotification[]) => INotification[]) => {
    setError(null);
    try {
      await request;
      setItems((list) => (list ? apply(list) : list));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  const markRead = (id: string) =>
    run(apiClient.patch(`/notifications/${id}/read`), (list) =>
      list.map((item) => (item._id === id ? { ...item, readAt: new Date() } : item)),
    );

  return (
    <>
      <PageHeading title={t('site.notifications')}>
        <label className="flex items-center gap-2 px-2 py-2 text-sm font-medium">
          <input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} className="h-4 w-4 accent-(--brand)" />
          {t('site.unreadOnly')}
        </label>
        {items?.some((item) => !item.readAt) && (
          <button
            type="button"
            onClick={() =>
              run(apiClient.post('/notifications/mark-all-read'), (list) => list.map((item) => ({ ...item, readAt: item.readAt ?? new Date() })))
            }
            className="rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised"
          >
            {t('site.markAllRead')}
          </button>
        )}
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}
      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : items.length === 0 ? (
        !error && <EmptyState title={t('site.noNotifications')} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {items.map((item) => (
            <li key={item._id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-5">
              <div className="flex min-w-0 gap-3">
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${item.readAt ? '' : 'bg-accent'}`}>
                  {!item.readAt && <span className="sr-only">{t('site.unreadWord')}</span>}
                </span>
                <div className="min-w-0">
                  <h2 dir="auto" className={item.readAt ? 'font-medium' : 'font-bold'}>
                    {item.actionUrl ? (
                      <Link href={item.actionUrl} onClick={() => !item.readAt && markRead(item._id)} className="hover:text-accent hover:underline">{item.title}</Link>
                    ) : (
                      item.title
                    )}
                  </h2>
                  <p dir="auto" className="text-sm text-ink-2">{item.body}</p>
                  <p className="mt-1 text-sm text-ink-3">
                    {formatDateTime(item.createdAt)}
                    {item.priority === NotificationPriority.URGENT && <span className="ms-2 font-semibold text-bad">{t('site.urgent')}</span>}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1 ps-3 sm:ps-0">
                {!item.readAt && (
                  <button type="button" onClick={() => markRead(item._id)} aria-label={`${t('site.markRead')}: ${item.title}`} className={`${quiet} text-accent`}>
                    {t('site.markRead')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => run(apiClient.delete(`/notifications/${item._id}`), (list) => list.filter((entry) => entry._id !== item._id))}
                  aria-label={`${t('site.remove')}: ${item.title}`}
                  className={`${quiet} text-ink-2`}
                >
                  {t('site.remove')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function NotificationsPage() {
  return (
    <Page roles={Object.values(UserRole)}>
      <Notifications />
    </Page>
  );
}
