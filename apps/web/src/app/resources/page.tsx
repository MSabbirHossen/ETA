"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ResourceAccessType, ResourceType, type IResourceSummary } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { RESOURCE_KEYS } from '../../lib/labels';

export default function ResourcesPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [resources, setResources] = useState<IResourceSummary[] | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (search.trim()) params.set('search', search.trim());
      apiClient
        .get<{ resources: IResourceSummary[] } | IResourceSummary[]>(`/resources?${params}`, { requiresAuth: false })
        .then((result) => {
          if (!active) return;
          setResources((Array.isArray(result) ? result : result?.resources) ?? []);
          setError(null);
        })
        .catch((err: Error) => {
          if (!active) return;
          setResources([]);
          setError(err.message);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [type, search]);

  return (
    <Page>
      <PageHeading title={t('site.resources')} description={t('site.resourcesText')} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label={t('site.searchResources')}
          placeholder={t('site.searchResources')}
          className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value)}
          aria-label={t('site.allTypes')}
          className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
        >
          <option value="">{t('site.allTypes')}</option>
          {Object.values(ResourceType).map((value) => (
            <option key={value} value={value}>{t(RESOURCE_KEYS[value])}</option>
          ))}
        </select>
      </div>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !resources ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : resources.length === 0 ? (
        <EmptyState title={search || type ? t('site.noMatch') : t('site.noResources')} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {resources.map((resource) => (
            <li key={resource.id} className="grid gap-x-10 gap-y-2 py-5 md:grid-cols-[1fr_14rem]">
              <div>
                <h2 dir="auto" className="text-lg font-semibold">
                  <Link href={`/resources/${resource.slug}`} className="hover:text-accent hover:underline">{resource.title}</Link>
                </h2>
                <p dir="auto" className="mt-1 line-clamp-2 max-w-prose text-ink-2">{resource.description}</p>
              </div>
              <p className="text-sm text-ink-2 md:text-end">
                <span className="block font-medium text-ink">{t(RESOURCE_KEYS[resource.resourceType])}</span>
                {resource.category && <bdi className="block">{resource.category}</bdi>}
                {!user && resource.accessType === ResourceAccessType.MEMBERS_ONLY && t('site.membersOnly')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
