"use client";

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { IBlogPostSummary, IPublicHomeData, IResourceSummary } from '@eta/types';
import { Header } from '../layout/Header';
import { Footer } from '../layout/Footer';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';

interface CourseRow {
  id: string;
  code: string;
  title: string;
  description?: string;
  level?: string;
  duration?: string;
}
interface NoticeRow {
  id: string;
  title: string;
  summary?: string;
  publishAt: string;
}
interface EventRow {
  id: string;
  title: string;
  location?: string;
  startAt: string;
}

const container = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';
const heading = 'text-2xl font-bold sm:text-3xl';
const textLink = 'font-semibold text-accent hover:underline';
const publicOnly = { requiresAuth: false };

/** Only links within the site or to secure pages, whatever was typed in the website editor */
function safeLink(url: string | undefined, fallback: string): string {
  return url && (/^\/(?!\/)/.test(url) || url.startsWith('https://')) ? url : fallback;
}

function CertificateCheck() {
  const { t } = useI18n();
  const router = useRouter();
  const [code, setCode] = useState('');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = code.trim();
        if (value) router.push(`/certificate/verify/${encodeURIComponent(value)}`);
      }}
      className={`${container} grid grid-cols-[minmax(0,1fr)] items-center gap-x-10 gap-y-4 py-8 lg:grid-cols-[1fr_minmax(0,28rem)]`}
    >
      <div>
        <h2 className="text-lg font-bold">{t('site.checkCertificate')}</h2>
        <p className="text-ink-2">{t('site.certificateHint')}</p>
      </div>
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          aria-label={t('site.certificateCode')}
          placeholder={t('site.certificateCode')}
          autoComplete="off"
          spellCheck={false}
          className="h-12 min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-4 text-base placeholder:text-ink-3"
        />
        <button type="submit" className="btn-brand-primary h-12 shrink-0 rounded-lg px-6">
          {t('site.check')}
        </button>
      </div>
    </form>
  );
}

export function HomePage() {
  const { t, locale, formatDate } = useI18n();
  const [data, setData] = useState<IPublicHomeData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [posts, setPosts] = useState<IBlogPostSummary[]>([]);
  const [resources, setResources] = useState<IResourceSummary[]>([]);

  useEffect(() => {
    let active = true;
    // Each part of the page is optional, so one failure must not hide the others
    apiClient
      .get<IPublicHomeData>('/cms/public/home', publicOnly)
      .then((result) => active && setData(result))
      .catch(() => undefined)
      .finally(() => active && setLoaded(true));
    apiClient
      .get<{ posts: IBlogPostSummary[] } | IBlogPostSummary[]>('/blog?limit=3', publicOnly)
      .then((result) => active && setPosts(Array.isArray(result) ? result : (result?.posts ?? [])))
      .catch(() => undefined);
    apiClient
      .get<{ resources: IResourceSummary[] } | IResourceSummary[]>('/resources?limit=3', publicOnly)
      .then((result) => active && setResources(Array.isArray(result) ? result : (result?.resources ?? [])))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // The website editor holds one language, so other languages use the built-in text
  const hero = locale === 'en' ? data?.hero : undefined;
  const heroTitle = [hero?.title, hero?.highlightedTitle].filter(Boolean).join(' ') || t('site.heroTitle');
  const courses = (data?.featuredCourses ?? []) as CourseRow[];
  const notices = (data?.publicNotices ?? []) as NoticeRow[];
  const events = (data?.upcomingEvents ?? []) as EventRow[];
  const statistics = data?.statistics ?? [];
  const team = data?.leadership ?? [];
  const testimonials = data?.testimonials ?? [];
  const faqs = data?.faqs ?? [];

  const steps = [
    { title: t('site.step1Title'), text: t('site.step1Text') },
    { title: t('site.step2Title'), text: t('site.step2Text') },
    { title: t('site.step3Title'), text: t('site.step3Text') },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Header />
      <main id="content" className="flex-1">
        <section className="relative isolate overflow-hidden bg-[#073C84] text-white">
          {/* The mortarboard and rising arrow of the logo, cropped by the edge of the panel */}
          <Image
            src="/brand/svg/eta-symbol.svg"
            alt=""
            width={760}
            height={760}
            unoptimized
            priority
            className="pointer-events-none absolute -end-52 -top-6 -z-10 w-[34rem] max-w-none opacity-25 lg:-end-16 lg:-top-20 lg:w-[46rem] lg:opacity-100"
          />
          <div className={`${container} py-16 sm:py-24 lg:py-32`}>
            <h1 className="max-w-2xl text-4xl font-bold leading-[1.1] sm:text-5xl lg:max-w-[38rem] lg:text-6xl">
              {heroTitle}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/90">
              {hero?.description || t('site.heroText')}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href={safeLink(hero?.primaryCtaLink, '/admissions/apply')}
                className="inline-flex min-h-12 items-center rounded-lg bg-white px-6 font-semibold text-[#073C84] hover:bg-[#E0ECFB]"
              >
                {hero?.primaryCtaText || t('site.applyForAdmission')}
              </Link>
              <Link
                href={safeLink(hero?.secondaryCtaLink, '/courses')}
                className="inline-flex min-h-12 items-center rounded-lg border border-white/60 bg-[#073C84] px-6 font-semibold text-white hover:bg-[#0752B5]"
              >
                {hero?.secondaryCtaText || t('site.seeCourses')}
              </Link>
            </div>
          </div>
        </section>

        <section className="border-b border-line bg-surface">
          <CertificateCheck />
        </section>

        <section id="programs" className={`${container} py-16 lg:py-20`}>
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className={heading}>{t('site.openCourses')}</h2>
            <Link href="/courses" className={textLink}>
              {t('site.allCourses')}
            </Link>
          </div>
          {courses.length > 0 ? (
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {courses.map((course) => (
                <li key={course.id}>
                  <Link
                    href={`/admissions/apply?courseCode=${encodeURIComponent(course.code)}`}
                    className="group grid gap-x-8 gap-y-1 py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_9rem] md:items-baseline"
                  >
                    <span className="bidi-auto text-lg font-semibold group-hover:text-accent group-hover:underline">
                      {course.title}
                    </span>
                    <span className="bidi-auto line-clamp-2 text-ink-2">{course.description}</span>
                    <span className="text-ink-3 md:text-end">
                      {[course.duration, course.level].filter(Boolean).join(', ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            loaded && <p className="mt-4 max-w-2xl text-ink-2">{t('site.noCourses')}</p>
          )}
        </section>

        <section className="border-y border-line bg-surface">
          <div className={`${container} py-16 lg:py-20`}>
            <h2 className={heading}>{t('site.howItWorks')}</h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-0">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="md:border-s md:border-line md:px-8 md:first:border-s-0 md:first:ps-0"
                >
                  <h3 className="text-xl font-semibold">
                    <span className="text-accent">{index + 1}.</span> {step.title}
                  </h3>
                  <p className="mt-2 max-w-prose text-ink-2">{step.text}</p>
                </li>
              ))}
            </ol>
            {statistics.length > 0 && (
              <dl className="mt-12 flex flex-wrap gap-x-12 gap-y-5 border-t border-line pt-8">
                {statistics.map((item) => (
                  <div key={item.id ?? item.label} className="flex flex-col-reverse">
                    <dt className="text-ink-2">{item.label}</dt>
                    <dd className="text-2xl font-bold">{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>

        {(notices.length > 0 || events.length > 0) && (
          <section className={`${container} grid gap-12 py-16 lg:grid-cols-2 lg:py-20`}>
            {notices.length > 0 && (
              <div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line pb-4">
                  <h2 className={heading}>{t('site.announcements')}</h2>
                  <Link href="/announcements" className={textLink}>
                    {t('site.allNotices')}
                  </Link>
                </div>
                <ul className="divide-y divide-line">
                  {notices.map((notice) => (
                    <li key={notice.id} className="py-4">
                      <h3 className="bidi-auto font-semibold">{notice.title}</h3>
                      {notice.summary && <p className="bidi-auto mt-1 text-ink-2">{notice.summary}</p>}
                      <p className="mt-1 text-sm text-ink-3">{formatDate(notice.publishAt)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {events.length > 0 && (
              <div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line pb-4">
                  <h2 className={heading}>{t('site.upcoming')}</h2>
                  <Link href="/calendar" className={textLink}>
                    {t('site.openCalendar')}
                  </Link>
                </div>
                <ul className="divide-y divide-line">
                  {events.map((event) => (
                    <li key={event.id} className="grid grid-cols-[6rem_1fr] gap-4 py-4">
                      <time dateTime={event.startAt} className="font-semibold text-accent">
                        {formatDate(event.startAt, { month: 'short', day: 'numeric' })}
                      </time>
                      <div>
                        <h3 className="bidi-auto font-semibold">{event.title}</h3>
                        {event.location && <p className="bidi-auto text-ink-2">{event.location}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {team.length > 0 && (
          <section id="leadership" className="border-t border-line bg-surface">
            <div className={`${container} py-16 lg:py-20`}>
              <h2 className={heading}>{t('site.team')}</h2>
              <ul className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                {team.map((person) => (
                  <li key={person.id ?? person.name}>
                    <h3 className="bidi-auto text-lg font-semibold">{person.name}</h3>
                    <p className="bidi-auto text-accent">{person.designation}</p>
                    <p className="bidi-auto mt-2 text-ink-2">{person.biography}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {testimonials.length > 0 && (
          <section className={`${container} py-16 lg:py-20`}>
            <h2 className={heading}>{t('site.studentsSay')}</h2>
            <ul className="mt-8 grid gap-10 md:grid-cols-2">
              {testimonials.map((item) => (
                <li key={item.id ?? item.name}>
                  <figure className="border-s-4 border-brand ps-5">
                    <blockquote className="bidi-auto text-lg leading-relaxed">{item.quote}</blockquote>
                    <figcaption className="bidi-auto mt-3 text-ink-2">
                      {item.name}, {item.role}
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(posts.length > 0 || resources.length > 0) && (
          <section className="border-t border-line bg-surface">
            <div className={`${container} grid gap-12 py-16 lg:grid-cols-2 lg:py-20`}>
              {posts.length > 0 && (
                <div>
                  <h2 className={heading}>{t('site.fromTheBlog')}</h2>
                  <ul className="mt-6 space-y-5">
                    {posts.map((post) => (
                      <li key={post.id}>
                        <Link href={`/blog/${post.slug}`} className="bidi-auto text-lg font-semibold hover:text-accent hover:underline">
                          {post.title}
                        </Link>
                        <p className="bidi-auto line-clamp-2 text-ink-2">{post.excerpt}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {resources.length > 0 && (
                <div>
                  <h2 className={heading}>{t('site.freeResources')}</h2>
                  <ul className="mt-6 space-y-5">
                    {resources.map((resource) => (
                      <li key={resource.id}>
                        <Link href={`/resources/${resource.slug}`} className="bidi-auto text-lg font-semibold hover:text-accent hover:underline">
                          {resource.title}
                        </Link>
                        <p className="bidi-auto line-clamp-2 text-ink-2">{resource.description}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {faqs.length > 0 && (
          <section id="faq" className={`${container} grid gap-8 py-16 lg:grid-cols-[1fr_2fr] lg:py-20`}>
            <h2 className={heading}>{t('site.questions')}</h2>
            <div className="divide-y divide-line border-y border-line">
              {faqs.map((faq) => (
                <details key={faq.id ?? faq.question} className="py-4">
                  <summary className="bidi-auto text-lg font-semibold">{faq.question}</summary>
                  <p className="bidi-auto mt-2 max-w-prose text-ink-2">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer siteSettings={data?.siteSettings} />
    </div>
  );
}
