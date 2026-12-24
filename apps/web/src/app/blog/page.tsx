"use client";

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { IBlogCategory, IBlogPostSummary } from '@eta/types';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { EmptyState } from '../../components/ui/EmptyState';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';

function BlogList() {
  const { t, formatDate } = useI18n();
  const router = useRouter();
  const tag = useSearchParams().get('tag') ?? '';
  const [posts, setPosts] = useState<IBlogPostSummary[] | null>(null);
  const [categories, setCategories] = useState<IBlogCategory[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // The topic picker is optional, so its failure must not hide the articles
    apiClient
      .get<IBlogCategory[]>('/blog/categories', { requiresAuth: false })
      .then((list) => active && setCategories(Array.isArray(list) ? list : []))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (tag) params.set('tag', tag);
      if (search.trim()) params.set('search', search.trim());
      apiClient
        .get<{ posts: IBlogPostSummary[] } | IBlogPostSummary[]>(`/blog?${params}`, { requiresAuth: false })
        .then((result) => {
          if (!active) return;
          setPosts((Array.isArray(result) ? result : result?.posts) ?? []);
          setError(null);
        })
        .catch((err: Error) => {
          if (!active) return;
          setPosts([]);
          setError(err.message);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [category, tag, search]);

  const filtered = Boolean(category || tag || search.trim());

  return (
    <>
      <PageHeading title={t('site.blog')} description={t('site.blogText')} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label={t('site.searchBlog')}
          placeholder={t('site.searchBlog')}
          className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
        />
        {categories.length > 0 && (
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label={t('site.allTopics')}
            className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
          >
            <option value="">{t('site.allTopics')}</option>
            {categories.map((item) => (
              <option key={item.slug} value={item.slug}>{item.name}</option>
            ))}
          </select>
        )}
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('');
              if (tag) router.replace('/blog');
            }}
            className="rounded-lg px-2 py-1.5 text-start text-sm font-semibold text-accent hover:bg-raised"
          >
            {t('site.clearFilters')}
          </button>
        )}
      </div>
      {error ? (
        <Notice type="error">{error}</Notice>
      ) : !posts ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : posts.length === 0 ? (
        <EmptyState title={filtered ? t('site.noMatch') : t('site.noArticles')} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {posts.map((post) => (
            <li key={post.id} className="grid gap-x-10 gap-y-2 py-6 md:grid-cols-[1fr_14rem]">
              <div>
                <h2 dir="auto" className="text-xl font-semibold">
                  <Link href={`/blog/${post.slug}`} className="hover:text-accent hover:underline">{post.title}</Link>
                </h2>
                <p dir="auto" className="mt-1.5 max-w-prose text-ink-2">{post.excerpt}</p>
              </div>
              <p className="text-sm text-ink-2 md:text-end">
                <bdi className="block font-medium text-ink">{post.authorName}</bdi>
                {post.publishedAt && <span className="block">{formatDate(post.publishedAt)}</span>}
                <span>{t('site.readingTime', { count: post.readingTime })}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function BlogPage() {
  return (
    <Page>
      <Suspense>
        <BlogList />
      </Suspense>
    </Page>
  );
}
