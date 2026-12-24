"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ConversationStatus,
  type ConversationListResponse,
  type IConversation,
  type IMessage,
  type MessageListResponse, UserRole } from '@eta/types';
import { ArrowLeft, Archive, ArchiveRestore, Send, X } from 'lucide-react';
import { ETALoader } from '../../components/brand/ETALoader';
import { Page } from '../../components/layout/Page';
import { ConfirmDialog, type Confirmation } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Notice } from '../../components/ui/Notice';
import { PageHeading } from '../../components/ui/PageHeading';
import { RecordForm, optional, text } from '../../components/ui/RecordForm';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';

interface Contact {
  _id: string;
  name: string;
  role: string;
  /** The child a guardian's message is about */
  studentId?: string;
}

const REFRESH_MS = 10_000;

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'That did not work. Try again.');

export default function MessagesPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<IConversation[] | null>(null);
  const [selected, setSelected] = useState<IConversation | null>(null);
  const [thread, setThread] = useState<{ id: string; messages: IMessage[] } | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(ConversationStatus.ACTIVE);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [editing, setEditing] = useState<IMessage | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const myId = user?._id;
  const selectedId = selected?.id;
  const messages = thread && thread.id === selectedId ? thread.messages : null;

  const loadConversations = useCallback(async () => {
    const params = new URLSearchParams({ status: filter });
    if (search.trim()) params.set('search', search.trim());
    const result = await apiClient.get<ConversationListResponse>(`/conversations?${params}`);
    return result.conversations ?? [];
  }, [filter, search]);

  useEffect(() => {
    if (!myId) return;
    let active = true;
    const refresh = () =>
      loadConversations()
        .then((list) => active && setConversations(list))
        .catch((err) => {
          if (!active) return;
          setConversations((current) => current ?? []);
          setError(messageOf(err));
        });
    const first = setTimeout(refresh, 200);
    const interval = setInterval(refresh, REFRESH_MS);
    return () => {
      active = false;
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [myId, loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const refresh = () =>
      apiClient
        .get<MessageListResponse>(`/conversations/${selectedId}/messages?limit=50`)
        .then((result) => active && setThread({ id: selectedId, messages: result.messages ?? [] }))
        .catch((err) => active && setError(messageOf(err)));
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedId]);

  const lastMessageId = messages?.[messages.length - 1]?.id;
  useEffect(() => {
    const box = threadRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastMessageId]);

  const otherPerson = (conversation: IConversation) =>
    conversation.participants.find((person) => person.userId !== myId) ?? conversation.participants[0];

  const updateMessages = (change: (list: IMessage[]) => IMessage[]) =>
    setThread((current) => current && { ...current, messages: change(current.messages) });

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!selectedId || !body || sending) return;
    setSending(true);
    setError(null);
    try {
      const message = await apiClient.post<IMessage>(`/conversations/${selectedId}/messages`, {
        body,
        replyToMessageId: replyTo?.id,
        clientMessageId: crypto.randomUUID(),
      });
      updateMessages((list) => [...list.filter((item) => item.id !== message.id), message]);
      setDraft('');
      setReplyTo(null);
      setConversations(await loadConversations());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSending(false);
    }
  };

  const startConversation = async () => {
    setError(null);
    try {
      setContacts((await apiClient.get<Contact[]>('/conversations/contacts')) ?? []);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const toggleArchive = async (conversation: IConversation) => {
    try {
      const action = filter === ConversationStatus.ARCHIVED ? 'unarchive' : 'archive';
      await apiClient.post(`/conversations/${conversation.id}/${action}`);
      setSelected(null);
      setConversations(await loadConversations());
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const askDelete = (message: IMessage) =>
    setConfirmation({
      title: t('site.deleteMessage'),
      body: t('site.deleteMessageText'),
      confirmLabel: t('site.deleteWord'),
      destructive: true,
      onConfirm: async () => {
        await apiClient.delete(`/messages/${message.id}`);
        updateMessages((list) =>
          list.map((item) =>
            item.id === message.id ? { ...item, isDeleted: true, body: t('site.messageDeleted') } : item,
          ),
        );
      },
    });

  const contactKey = (contact: Contact) => `${contact._id}:${contact.studentId ?? ''}`;
  const person = selected && otherPerson(selected);
  const small = 'rounded px-1 py-0.5 text-xs font-medium text-ink-2 hover:text-ink hover:underline';

  return (
    <Page roles={Object.values(UserRole)}>
      <PageHeading title={t('messages.title')}>
        <button type="button" onClick={startConversation} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
          {t('messages.newConversation')}
        </button>
      </PageHeading>
      {error && <Notice type="error">{error}</Notice>}

      <div className="grid h-[min(44rem,calc(100dvh-15rem))] min-h-[26rem] overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-[20rem_1fr]">
        <section
          aria-label={t('messages.conversations')}
          className={`min-h-0 flex-col border-line lg:flex lg:border-e ${selected ? 'hidden' : 'flex'}`}
        >
          <div className="space-y-3 border-b border-line p-3">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t('messages.searchPlaceholder')}
              placeholder={t('messages.searchPlaceholder')}
              className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
            />
            <div className="flex gap-1">
              {[ConversationStatus.ACTIVE, ConversationStatus.ARCHIVED].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setSelected(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                    filter === value ? 'bg-brand-soft text-accent' : 'text-ink-2 hover:bg-raised'
                  }`}
                >
                  {value === ConversationStatus.ACTIVE ? t('messages.active') : t('messages.archived')}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!conversations ? (
              <div className="flex justify-center py-12"><ETALoader size="sm" label={t('common.loading')} /></div>
            ) : conversations.length === 0 ? (
              <p className="p-6 text-center text-sm text-ink-2">
                {search ? t('messages.noMatchingThreads') : t('messages.startConversationPrompt')}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {conversations.map((conversation) => {
                  const other = otherPerson(conversation);
                  const unread =
                    conversation.id === selectedId
                      ? 0
                      : (conversation.participants.find((item) => item.userId === myId)?.unreadCount ?? 0);
                  return (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        aria-current={conversation.id === selectedId || undefined}
                        onClick={() => {
                          setSelected(conversation);
                          setReplyTo(null);
                          setDraft('');
                        }}
                        className={`block w-full px-4 py-3 text-start ${
                          conversation.id === selectedId ? 'bg-brand-soft' : 'hover:bg-raised'
                        }`}
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={`truncate text-sm ${unread ? 'font-bold' : 'font-semibold'}`}>
                            {other?.name || label(other?.role)}
                          </span>
                          {conversation.lastMessageAt && (
                            <span className="shrink-0 text-xs text-ink-3">
                              {new Date(conversation.lastMessageAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </span>
                          )}
                        </span>
                        {conversation.subject && <span className="block truncate text-sm text-ink-2">{conversation.subject}</span>}
                        <span className="flex items-center justify-between gap-3">
                          <span dir="auto" className="truncate text-sm text-ink-3">{conversation.lastMessage?.bodyPreview}</span>
                          {unread > 0 && (
                            <span className="shrink-0 rounded-full bg-brand px-1.5 text-xs font-semibold text-white">
                              {unread}<span className="sr-only"> {t('messages.unread')}</span>
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className={`min-h-0 min-w-0 flex-col lg:flex ${selected ? 'flex' : 'hidden'}`}>
          {!selected || !person ? (
            <p className="m-auto p-8 text-sm text-ink-2">{t('messages.selectToChat')}</p>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label={t('site.backToList')}
                  className="rounded-lg p-2 text-ink-2 hover:bg-raised lg:hidden"
                >
                  <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1 px-1">
                  <h2 className="truncate font-semibold">{person.name || label(person.role)}</h2>
                  <p className="truncate text-sm text-ink-2">
                    {label(person.role)}{selected.subject ? `, ${selected.subject}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleArchive(selected)}
                  aria-label={filter === ConversationStatus.ARCHIVED ? 'Move back to active' : 'Archive conversation'}
                  title={filter === ConversationStatus.ARCHIVED ? 'Move back to active' : 'Archive conversation'}
                  className="rounded-lg p-2 text-ink-2 hover:bg-raised"
                >
                  {filter === ConversationStatus.ARCHIVED ? (
                    <ArchiveRestore className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Archive className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div ref={threadRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
                {!messages ? (
                  <div className="flex justify-center py-12"><ETALoader size="sm" label={t('common.loading')} /></div>
                ) : (
                  messages.map((message) => {
                    const mine = message.senderId === myId;
                    return (
                      <div key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm sm:max-w-md ${
                            mine ? 'bg-brand text-white' : 'bg-raised text-ink'
                          } ${message.isDeleted ? 'italic opacity-70' : ''}`}
                        >
                          {message.replyTo && (
                            <p className="mb-1.5 border-s-2 border-current ps-2 text-xs opacity-80">
                              {message.replyTo.senderName}: {message.replyTo.bodyPreview}
                            </p>
                          )}
                          <p dir="auto" className="whitespace-pre-wrap break-words">{message.body}</p>
                        </div>
                        <div className="mt-1 flex items-center gap-1 text-xs text-ink-3">
                          <time dateTime={message.createdAt} className="px-1">
                            {new Date(message.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            {message.isEdited && ', edited'}
                          </time>
                          {!message.isDeleted && (
                            <>
                              <button type="button" className={small} onClick={() => setReplyTo(message)}>{t('messages.reply')}</button>
                              {mine && (
                                <>
                                  <button type="button" className={small} onClick={() => setEditing(message)}>{t('site.editWord')}</button>
                                  <button type="button" className={small} onClick={() => askDelete(message)}>{t('site.deleteWord')}</button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={send} className="border-t border-line p-3">
                {replyTo && (
                  <div className="mb-2 flex items-center gap-2 rounded-lg bg-raised px-3 py-1.5 text-sm text-ink-2">
                    <span className="min-w-0 flex-1 truncate">{t('site.replyingTo', { name: replyTo.senderName })}: {replyTo.body}</span>
                    <button type="button" onClick={() => setReplyTo(null)} aria-label={t('site.cancel')} className="rounded p-1 hover:text-ink">
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    dir="auto"
                    rows={2}
                    maxLength={5000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    aria-label={t('messages.typeMessage')}
                    placeholder={t('messages.typeMessage')}
                    className="min-w-0 flex-1 resize-none rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label={t('messages.send')}
                    className="btn-brand-primary rounded-lg p-3 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {contacts && contacts.length === 0 && (
        <Dialog title={t('site.nobodyToMessage')} onClose={() => setContacts(null)}>
          <p>{t('site.nobodyToMessageText')}</p>
        </Dialog>
      )}
      {contacts && contacts.length > 0 && (
        <RecordForm
          title={t('messages.newConversation')}
          submitLabel={t('messages.send')}
          fields={[
            {
              name: 'contact',
              label: t('site.writeTo'),
              type: 'select',
              required: true,
              options: contacts.map((contact) => ({ value: contactKey(contact), label: `${contact.name}, ${label(contact.role).toLowerCase()}` })),
            },
            { name: 'subject', label: t('site.subject'), maxLength: 200 },
            { name: 'message', label: t('site.message'), type: 'textarea', required: true, maxLength: 5000 },
          ]}
          initial={{ contact: contacts.length === 1 ? contactKey(contacts[0]) : '', subject: '', message: '' }}
          onClose={() => setContacts(null)}
          onSubmit={async (values) => {
            const contact = contacts.find((item) => contactKey(item) === values.contact);
            if (!contact) throw new Error('Choose who to write to.');
            const result = await apiClient.post<{ conversation: IConversation }>('/conversations', {
              recipientId: contact._id,
              studentId: contact.studentId,
              subject: optional(values.subject),
              initialMessage: text(values.message),
            });
            setContacts(null);
            setFilter(ConversationStatus.ACTIVE);
            setSelected(result.conversation);
            setConversations(await loadConversations());
          }}
        />
      )}
      {editing && (
        <RecordForm
          title={t('site.editMessage')}
          submitLabel={t('site.save')}
          fields={[{ name: 'body', label: t('site.message'), type: 'textarea', required: true, maxLength: 5000 }]}
          initial={{ body: editing.body }}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const updated = await apiClient.patch<IMessage>(`/messages/${editing.id}`, { body: text(values.body) });
            updateMessages((list) => list.map((item) => (item.id === updated.id ? updated : item)));
            setEditing(null);
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </Page>
  );
}
