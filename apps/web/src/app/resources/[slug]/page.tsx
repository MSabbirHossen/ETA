"use client";

import { use, useCallback } from 'react';
import Link from 'next/link';
import type { IResource, IResourceSummary } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { useRecords } from '../../../components/records/useRecords';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { ApiClientError, apiClient } from '../../../lib/api-client';
import { RESOURCE_KEYS } from '../../../lib/labels';
import { embedUrl } from '../../../lib/video';

interface Loaded {
  resource: IResource | null;
  relatedResources?: IResourceSummary[];
}

function fileSize(bytes?: number) {
  if (!bytes) return '';
  return bytes < 1_048_576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`;
}

function ResourceDetails({ slug }: { slug: string }) {
  const { t, formatDate } = useI18n();
  const { status, user } = useAuth();
  const load = useCallback(
    (key: string): Promise<Loaded> =>
      // The user in the key makes the page load again after signing in
      apiClient.get<Loaded>(`/resources/${encodeURIComponent(key.split('|')[0])}`).catch((err) => {
        if (err instanceof ApiClientError && err.statusCode === 401) return { resource: null };
        throw err;
      }),
    [],
  );
  const { data, error } = useRecords(status === 'loading' ? undefined : `${slug}|${user?._id ?? ''}`, load);
  const button = 'rounded-lg px-4 py-2 text-sm font-semibold';

  if (error) {
    return (
      <EmptyState title={t('site.resourceMissing')} description={error}>
        <Link href="/resources" className={`btn-brand-primary ${button}`}>{t('site.resources')}</Link>
      </EmptyState>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  if (!data.resource) {
    return (
      <EmptyState title={t('site.membersOnly')} description={t('site.membersOnlyText')}>
        <Link href={`/login?redirect=${encodeURIComponent(`/resources/${slug}`)}`} className={`btn-brand-primary ${button}`}>
          {t('nav.signIn')}
        </Link>
      </EmptyState>
    );
  }

  const { resource, relatedResources = [] } = data;
  const player = resource.externalUrl ? embedUrl(resource.externalUrl) : null;

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <Link href="/resources" className="text-sm font-semibold text-accent hover:underline">{t('site.resources')}</Link>
        <h1 dir="auto" className="text-3xl font-bold leading-tight">{resource.title}</h1>
        <p className="text-sm text-ink-2">
          {[t(RESOURCE_KEYS[resource.resourceType]), resource.category, resource.authorName, resource.publishedAt && formatDate(resource.publishedAt)]
            .filter(Boolean)
            .join(', ')}
        </p>
      </header>
      {player && (
        <iframe
          src={player}
          title={resource.title}
          allow="fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="aspect-video w-full rounded-xl border border-line bg-black"
        />
      )}
      <p dir="auto" className="max-w-prose whitespace-pre-line text-lg leading-relaxed">{resource.description}</p>
      <div className="flex flex-wrap gap-2">
        {resource.fileUrl && (
          <a href={resource.fileUrl} target="_blank" rel="noopener noreferrer" className={`btn-brand-primary ${button}`}>
            {t('site.downloadFile')} {fileSize(resource.fileSize)}
          </a>
        )}
        {resource.externalUrl && (
          <a href={resource.externalUrl} target="_blank" rel="noopener noreferrer" className={`border border-line-strong hover:bg-raised ${button}`}>
            {t('site.openLink')}
          </a>
        )}
      </div>
      {relatedResources.length > 0 && (
        <section className="border-t border-line pt-6">
          <h2 className="text-lg font-semibold">{t('site.related')}</h2>
          <ul className="mt-3 space-y-3">
            {relatedResources.map((item) => (
              <li key={item.id}>
                <Link href={`/resources/${item.slug}`} dir="auto" className="font-medium text-accent hover:underline">{item.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function ResourcePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return (
    <Page>
      <ResourceDetails slug={decodeURIComponent(slug)} />
    </Page>
  );
}
