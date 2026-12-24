"use client";

import { useEffect, useState } from 'react';
import { AnnouncementPriority, type IAnnouncement } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';

export default function AnnouncementsPage() {
  const { t, formatDate } = useI18n();
  const { user, status } = useAuth();
  const [items, setItems] = useState<IAnnouncement[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'loading') return;
    let active = true;
    apiClient
      .get<IAnnouncement[]>('/announcements')
      .then((list) => {
        if (!active) return;
        setItems(list ?? []);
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
  }, [status, user?._id]);

  return (
    <Page>
      <PageHeading title={t('site.announcements')} description={t('site.noticesText')} />
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : items.length === 0 ? (
        <EmptyState title={t('site.noNotices')} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item._id} className="grid gap-x-10 gap-y-2 py-6 md:grid-cols-[11rem_1fr]">
              <p className="text-sm text-ink-2">
                {formatDate(item.publishedAt ?? item.publishAt ?? item.createdAt)}
                {item.priority !== AnnouncementPriority.NORMAL && (
                  <span className={`block font-semibold ${item.priority === AnnouncementPriority.URGENT ? 'text-bad' : 'text-warn'}`}>
                    {item.priority === AnnouncementPriority.URGENT ? t('site.urgent') : t('site.important')}
                  </span>
                )}
              </p>
              <article>
                <h2 dir="auto" className="text-lg font-semibold">{item.title}</h2>
                <p dir="auto" className="mt-1.5 max-w-prose whitespace-pre-line text-ink-2">{item.body}</p>
                {item.attachments && item.attachments.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {item.attachments.map((file) => (
                      <li key={file.url}>
                        <a href={file.url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                          <bdi>{file.title}</bdi>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
