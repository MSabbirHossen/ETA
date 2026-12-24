"use client";

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SearchResultType, type ISearchResponse } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';

const TYPES = new Set<string>(Object.values(SearchResultType));

function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.split(/\s+/).filter((word) => word.length > 1);
  if (words.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  // Splitting on a captured group puts every match at an odd position
  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 === 1 ? <mark key={index} className="rounded bg-brand-soft px-0.5 text-inherit">{part}</mark> : part,
      )}
    </>
  );
}

function SearchResults() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const query = (params.get('q') ?? '').trim();
  const typeParam = params.get('type') ?? '';
  const type = TYPES.has(typeParam) ? typeParam : '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const [value, setValue] = useState(query);
  const [state, setState] = useState<{ key: string; response?: ISearchResponse; error?: string } | null>(null);

  const key = new URLSearchParams({ q: query, page: String(page), limit: '15', ...(type && { types: type }) }).toString();
  const ready = query.length >= 2;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    apiClient
      .get<ISearchResponse>(`/search?${key}`)
      .then((response) => active && setState({ key, response }))
      .catch((err: Error) => active && setState({ key, error: err.message }));
    return () => {
      active = false;
    };
  }, [key, ready]);

  const go = (next: { q?: string; type?: string; page?: number }) => {
    const target = new URLSearchParams();
    const q = next.q ?? query;
    if (q) target.set('q', q);
    if (next.type ?? type) target.set('type', next.type ?? type);
    if (next.page && next.page > 1) target.set('page', String(next.page));
    router.push(`/search?${target}`);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    go({ q: value.trim(), type: '' });
  };

  const current = state?.key === key ? state : null;
  const response = current?.response;
  const facets = Object.entries(response?.facets ?? {}).filter(([, count]) => count);
  const button = 'rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';

  return (
    <>
      <PageHeading title={t('nav.search')} description={t('site.searchText')} />
      <form onSubmit={submit} role="search" className="flex max-w-2xl gap-2">
        <input
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={t('nav.search')}
          placeholder={t('site.searchHint')}
          className="h-12 min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-4 text-base"
        />
        <button type="submit" className="btn-brand-primary h-12 rounded-lg px-6">{t('nav.search')}</button>
      </form>

      {!ready ? null : current?.error ? (
        <Notice type="error">{current.error}</Notice>
      ) : !response ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : (
        <>
          {(facets.length > 1 || type) && (
            <select
              value={type}
              onChange={(event) => go({ type: event.target.value })}
              aria-label={t('site.allTypes')}
              className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
            >
              <option value="">{t('site.allTypes')}</option>
              {(type && !facets.some(([name]) => name === type) ? [[type, 0] as const, ...facets] : facets).map(([name, count]) => (
                <option key={name} value={name}>{label(name)}{count ? ` (${count})` : ''}</option>
              ))}
            </select>
          )}
          {response.results.length === 0 ? (
            <EmptyState title={t('site.noMatch')} />
          ) : (
            <>
              <p role="status" className="text-sm text-ink-2">{t('site.results', { count: response.total })}</p>
              <ul className="divide-y divide-line border-y border-line">
                {response.results.map((result) => (
                  <li key={`${result.type}-${result.id}`} className="py-4">
                    <p className="text-sm text-ink-2">
                      {label(result.type)}{result.subtitle && <>, <bdi>{result.subtitle}</bdi></>}
                    </p>
                    <h2 dir="auto" className="font-semibold">
                      <Link href={result.actionUrl} className="text-accent hover:underline">
                        <Highlight text={result.title} query={query} />
                      </Link>
                    </h2>
                    {result.snippet && (
                      <p dir="auto" className="mt-0.5 line-clamp-2 max-w-prose text-sm text-ink-2">
                        <Highlight text={result.snippet} query={query} />
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              {response.pages > 1 && (
                <div className="flex items-center justify-between">
                  <button type="button" className={button} disabled={page <= 1} onClick={() => go({ page: page - 1 })}>{t('site.previous')}</button>
                  <span className="text-sm text-ink-2 tabular-nums">{page} / {response.pages}</span>
                  <button type="button" className={button} disabled={page >= response.pages} onClick={() => go({ page: page + 1 })}>{t('site.next')}</button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

export default function SearchPage() {
  return (
    <Page>
      <Suspense>
        <SearchResults />
      </Suspense>
    </Page>
  );
}
