"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  UserRole,
  type IAIConversation,
  type IAIMessage,
  type ICitation,
  type ICourse,
  type IStudyPlan,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Tabs } from '../../../components/ui/Tabs';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ICitation[];
}

const field = 'rounded-lg border border-line-strong bg-field px-3 py-2 text-sm';
const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';

function Assistant() {
  const { t, locale } = useI18n();
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [courseId, setCourseId] = useState('');
  const [conversations, setConversations] = useState<IAIConversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([apiClient.get<ICourse[]>('/courses?mine=true'), apiClient.get<IAIConversation[]>('/ai/conversations')])
      .then(([courseList, list]) => {
        if (!active) return;
        setCourses(courseList ?? []);
        setConversations(list ?? []);
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, sending]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  const reset = () => {
    setConversationId(null);
    setMessages([]);
  };

  const open = (id: string) =>
    run(async () => {
      const data = await apiClient.get<{ messages: IAIMessage[] }>(`/ai/conversations/${id}`);
      setConversationId(id);
      setMessages(data.messages.filter((item): item is IAIMessage & Message => item.role !== 'system'));
    });

  const remove = (id: string) =>
    run(async () => {
      await apiClient.delete(`/ai/conversations/${id}`);
      setConversations((list) => list.filter((item) => item.id !== id));
      if (id === conversationId) reset();
    });

  const send = (event: FormEvent) => {
    event.preventDefault();
    const question = value.trim();
    if (!question || sending) return;
    const pending: Message = { id: `pending-${messages.length}`, role: 'user', content: question };
    setMessages((list) => [...list, pending]);
    setValue('');
    setSending(true);
    setError(null);
    apiClient
      .post<{ conversationId: string; messageId: string; content: string; citations: ICitation[] }>('/ai/chat', {
        message: question,
        conversationId: conversationId ?? undefined,
        courseId: courseId || undefined,
        language: locale,
      })
      .then(async (answer) => {
        setConversationId(answer.conversationId);
        setMessages((list) => [...list, { id: answer.messageId, role: 'assistant', content: answer.content, citations: answer.citations }]);
        setConversations((await apiClient.get<IAIConversation[]>('/ai/conversations')) ?? []);
      })
      .catch((err: Error) => {
        // Give the question back so that it does not have to be typed again
        setMessages((list) => list.filter((item) => item !== pending));
        setValue(question);
        setError(err.message);
      })
      .finally(() => setSending(false));
  };

  const copy = async (message: Message) => {
    await navigator.clipboard.writeText(message.content);
    setCopied(message.id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_16rem]">
      <div className="flex min-h-[60vh] min-w-0 flex-col">
        <div className="flex-1 space-y-6 pb-6">
          {messages.length === 0 && !sending && (
            <ul className="space-y-2">
              {[t('site.askExample1'), t('site.askExample2')].map((example) => (
                <li key={example}>
                  <button type="button" onClick={() => setValue(example)} className="rounded-lg border border-line px-4 py-2.5 text-start hover:bg-raised">
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {messages.map((message) =>
            message.role === 'user' ? (
              <p key={message.id} dir="auto" className="ms-auto w-fit max-w-[85%] whitespace-pre-line rounded-xl bg-brand px-4 py-2.5 text-white">{message.content}</p>
            ) : (
              <div key={message.id} className="max-w-prose space-y-3">
                <p dir="auto" className="whitespace-pre-line leading-relaxed">{message.content}</p>
                {message.citations && message.citations.length > 0 && (
                  <div className="text-sm">
                    <p className="font-semibold">{t('site.sources')}</p>
                    <ul className="mt-1 space-y-1">
                      {message.citations.map((source) => {
                        const name = [source.title, source.courseTitle].filter(Boolean).join(', ');
                        return (
                          <li key={`${source.sourceType}-${source.sourceId}-${source.title}`} dir="auto">
                            {source.url ? <Link href={source.url} className="text-accent hover:underline">{name}</Link> : name}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                <button type="button" onClick={() => copy(message)} className={`-ms-2 ${quiet}`}>
                  {copied === message.id ? t('site.copied') : t('site.copy')}
                </button>
              </div>
            ),
          )}
          {sending && <p role="status" className="text-sm text-ink-2">{t('site.lookingUp')}</p>}
          <div ref={end} />
        </div>
        <form onSubmit={send} className="sticky bottom-0 space-y-2 border-t border-line bg-canvas py-4">
          {error && <Notice type="error">{error}</Notice>}
          <div className="flex gap-2">
            <input
              value={value}
              onChange={(event) => setValue(event.target.value)}
              maxLength={1000}
              dir="auto"
              aria-label={t('site.askPlaceholder')}
              placeholder={t('site.askPlaceholder')}
              className="h-12 min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-4 text-base"
            />
            <button type="submit" disabled={sending || !value.trim()} className="btn-brand-primary h-12 rounded-lg px-6 disabled:opacity-50">{t('site.ask')}</button>
          </div>
        </form>
      </div>
      <aside className="space-y-5">
        {courses.length > 0 && (
          <label className="block text-sm font-medium">
            {t('site.course')}
            <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className={`mt-1 w-full font-normal ${field}`}>
              <option value="">{t('site.allCourses')}</option>
              {courses.map((course) => <option key={course._id} value={course._id}>{course.title}</option>)}
            </select>
          </label>
        )}
        {messages.length > 0 && <button type="button" onClick={reset} className={`-ms-2 ${quiet}`}>{t('site.newQuestion')}</button>}
        {conversations.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold">{t('site.earlier')}</h2>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {conversations.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => open(item.id)}
                    aria-current={item.id === conversationId || undefined}
                    className="min-w-0 flex-1 truncate py-2.5 text-start text-sm hover:text-accent aria-current:font-semibold"
                  >
                    <bdi>{item.title}</bdi>
                  </button>
                  <button type="button" onClick={() => remove(item.id)} aria-label={`${t('site.deleteQuestion')}: ${item.title}`} className="rounded-lg px-2 py-1 text-sm text-bad hover:bg-bad-soft">
                    {t('site.deleteQuestion')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}

function StudyPlan() {
  const { t } = useI18n();
  const [plan, setPlan] = useState<IStudyPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setLoading(true);
    setError(null);
    try {
      setPlan(await apiClient.get<IStudyPlan>('/ai/study-plan'));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">{t('site.studyPlanText')}</p>
        <button type="button" onClick={make} disabled={loading} className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50">{t('site.makePlan')}</button>
      </div>
      {error && <Notice type="error">{error}</Notice>}
      {loading ? (
        <div className="flex justify-center py-16"><ETALoader size="md" label={t('common.loading')} /></div>
      ) : plan && (
        <div className="max-w-prose space-y-8">
          <p dir="auto" className="whitespace-pre-line leading-relaxed">{plan.summary}</p>
          {plan.weakTopics.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">{t('site.needsWork')}</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {plan.weakTopics.map((topic) => (
                  <li key={topic.subject} className="py-3">
                    <p className="flex justify-between gap-4 font-semibold"><bdi>{topic.subject}</bdi><span>{topic.scorePercentage}%</span></p>
                    <p dir="auto" className="text-sm text-ink-2">{topic.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {plan.recommendedActions.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">{t('site.studyNext')}</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {plan.recommendedActions.map((action, index) => (
                  <li key={index} className="py-3">
                    <p dir="auto" className="font-semibold">{action.title}</p>
                    <p dir="auto" className="text-sm text-ink-2">{action.courseTitle}. {action.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p dir="auto" className="text-sm text-ink-2">{plan.advisoryNotice}</p>
        </div>
      )}
    </div>
  );
}

function AskEta() {
  const { t } = useI18n();
  const { activeRole } = useAuth();
  const [tab, setTab] = useState<'ask' | 'plan'>('ask');
  return (
    <>
      <PageHeading title={t('site.askEta')} description={t('site.askText')} />
      {activeRole === UserRole.STUDENT && (
        <Tabs
          label={t('site.askEta')}
          tabs={[{ id: 'ask', name: t('site.ask') }, { id: 'plan', name: t('site.studyPlan') }]}
          active={tab}
          onChange={setTab}
        />
      )}
      {tab === 'ask' ? <Assistant /> : <StudyPlan />}
    </>
  );
}

export default function AskEtaPage() {
  return (
    <Page roles={[UserRole.STUDENT, UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <AskEta />
    </Page>
  );
}
