"use client";

import { use, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { IBlogPost, IBlogPostSummary } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Article } from '../../../components/content/Article';
import { Page } from '../../../components/layout/Page';
import { useRecords } from '../../../components/records/useRecords';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const load = (slug: string) =>
  apiClient.get<{ post: IBlogPost; relatedPosts?: IBlogPostSummary[] }>(`/blog/${encodeURIComponent(slug)}`, {
    requiresAuth: false,
  });

function BlogArticle({ slug }: { slug: string }) {
  const { t, formatDate } = useI18n();
  const { data, error } = useRecords(slug, load);
  const [copied, setCopied] = useState(false);

  if (error) {
    return (
      <EmptyState title={t('site.articleMissing')} description={error}>
        <Link href="/blog" className="btn-brand-primary rounded-lg px-4 py-2 text-sm">{t('site.blog')}</Link>
      </EmptyState>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;

  const { post, relatedPosts = [] } = data;
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-4">
        <Link href="/blog" className="text-sm font-semibold text-accent hover:underline">{t('site.blog')}</Link>
        <h1 dir="auto" className="text-3xl font-bold leading-tight sm:text-4xl">{post.title}</h1>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
          <p>
            <bdi className="font-medium text-ink">{post.authorName}</bdi>
            {post.authorRole && <>, <bdi>{post.authorRole}</bdi></>}
            <span className="block">
              {post.publishedAt && `${formatDate(post.publishedAt)}, `}
              {t('site.readingTime', { count: post.readingTime })}
            </span>
          </p>
          <button type="button" onClick={copyLink} className="rounded-lg border border-line-strong px-3 py-1.5 font-semibold hover:bg-raised">
            {copied ? t('site.linkCopied') : t('site.copyLink')}
          </button>
        </div>
      </header>
      {post.coverImage && (
        <div className="relative aspect-[2/1] overflow-hidden rounded-xl border border-line">
          <Image src={post.coverImage} alt="" fill priority sizes="(min-width: 768px) 48rem, 100vw" className="object-cover" />
        </div>
      )}
      <Article content={post.content} />
      {post.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <li key={tag}>
              <Link href={`/blog?tag=${encodeURIComponent(tag)}`} className="block rounded-lg bg-raised px-3 py-1 text-sm text-ink-2 hover:text-ink">
                {tag}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {relatedPosts.length > 0 && (
        <section className="border-t border-line pt-6">
          <h2 className="text-lg font-semibold">{t('site.related')}</h2>
          <ul className="mt-3 space-y-3">
            {relatedPosts.map((item) => (
              <li key={item.id}>
                <Link href={`/blog/${item.slug}`} dir="auto" className="font-medium text-accent hover:underline">{item.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function BlogArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return (
    <Page>
      <BlogArticle slug={decodeURIComponent(slug)} />
    </Page>
  );
}
