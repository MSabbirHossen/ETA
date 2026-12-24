"use client";

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ContentPublicationStatus,
  ResourceAccessType,
  ResourceType,
  UserRole,
  type IBlogCategory,
  type IBlogPost,
  type IResource,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog, type Confirmation } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { optional, RecordForm, text, type FormField, type FormValues } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { Tabs } from '../../../components/ui/Tabs';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

type Tab = 'posts' | 'resources' | 'categories';
type Editing = { kind: 'post'; item?: IBlogPost } | { kind: 'resource'; item?: IResource } | { kind: 'category' };

const quiet = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';
const list = (value: FormValues[string]) => text(value).split(',').map((part) => part.trim()).filter(Boolean);
const isLive = (item: { status: ContentPublicationStatus }) => item.status === ContentPublicationStatus.PUBLISHED;

const POST_FIELDS: FormField[] = [
  { name: 'title', label: 'Title', required: true, minLength: 3, maxLength: 200 },
  { name: 'excerpt', label: 'Short summary', type: 'textarea', required: true, minLength: 5, maxLength: 500, hint: 'Shown in the list and in search results.' },
  { name: 'content', label: 'Article', type: 'textarea', required: true, minLength: 5, rows: 14, hint: 'Leave an empty line between paragraphs. Start a line with ## for a heading or - for a list.' },
  { name: 'coverImage', label: 'Picture address', type: 'url', hint: 'A link that starts with https://' },
  { name: 'categories', label: 'Categories', half: true, hint: 'Separate with commas.' },
  { name: 'tags', label: 'Tags', half: true, hint: 'Separate with commas.' },
];
const RESOURCE_TYPES = [
  { value: ResourceType.DOCUMENT, label: 'Document' },
  { value: ResourceType.PDF, label: 'PDF' },
  { value: ResourceType.LEARNING_GUIDE, label: 'Study guide' },
  { value: ResourceType.VIDEO, label: 'Video' },
  { value: ResourceType.PUBLIC_LESSON, label: 'Lesson' },
  { value: ResourceType.TEMPLATE, label: 'Template' },
];
const RESOURCE_FIELDS: FormField[] = [
  { name: 'title', label: 'Title', required: true, minLength: 3, maxLength: 200 },
  { name: 'description', label: 'Description', type: 'textarea', required: true, minLength: 5, maxLength: 2000 },
  { name: 'resourceType', label: 'Type', type: 'select', required: true, half: true, options: RESOURCE_TYPES },
  {
    name: 'accessType',
    label: 'Who can open it',
    type: 'select',
    required: true,
    half: true,
    options: [
      { value: ResourceAccessType.PUBLIC, label: 'Everyone' },
      { value: ResourceAccessType.MEMBERS_ONLY, label: 'People with an account' },
    ],
  },
  { name: 'link', label: 'Link', type: 'url', required: true, hint: 'Where the file or video is, starting with https://' },
  { name: 'category', label: 'Subject', half: true, maxLength: 50 },
  { name: 'tags', label: 'Tags', half: true, hint: 'Separate with commas.' },
];

function ContentLibrary() {
  const { formatDate } = useI18n();
  const { activeRole } = useAuth();
  // Staff write drafts; an admin publishes and deletes
  const canPublish = activeRole !== UserRole.STAFF;
  const [tab, setTab] = useState<Tab>('posts');
  const [posts, setPosts] = useState<IBlogPost[] | null>(null);
  const [resources, setResources] = useState<IResource[]>([]);
  const [categories, setCategories] = useState<IBlogCategory[]>([]);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        apiClient.get<IBlogPost[] | { posts: IBlogPost[] }>('/blog/admin/all?limit=50'),
        apiClient.get<IResource[] | { resources: IResource[] }>('/resources/admin/all?limit=50'),
        apiClient.get<IBlogCategory[]>('/blog/admin/categories'),
      ]),
    [],
  );
  const show = useCallback(([blog, files, groups]: Awaited<ReturnType<typeof load>>) => {
    setPosts(Array.isArray(blog) ? blog : (blog?.posts ?? []));
    setResources(Array.isArray(files) ? files : (files?.resources ?? []));
    setCategories(groups ?? []);
  }, []);
  useEffect(() => {
    let active = true;
    load()
      .then((result) => active && show(result))
      .catch((err: Error) => {
        if (!active) return;
        setPosts([]);
        setNotice({ type: 'error', text: err.message });
      });
    return () => {
      active = false;
    };
  }, [load, show]);

  const draftSaved = canPublish ? 'Draft saved. Publish it when it is ready.' : 'Draft saved. An admin can publish it.';

  const done = async (message: string) => {
    setEditing(null);
    show(await load());
    setNotice({ type: 'success', text: message });
  };
  const confirmRemove = (title: string, endpoint: string) =>
    setConfirmation({
      title: `Delete "${title}"?`,
      body: 'It disappears from the website and cannot be brought back.',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        await apiClient.delete(endpoint);
        await done('Deleted.');
      },
    });
  const confirmVisibility = (item: { id: string; title: string; status: ContentPublicationStatus }, base: string) =>
    setConfirmation({
      title: isLive(item) ? `Take "${item.title}" off the website?` : `Publish "${item.title}"?`,
      body: isLive(item) ? 'You can publish it again later.' : 'Everyone who may open it sees it right away.',
      confirmLabel: isLive(item) ? 'Take off' : 'Publish',
      onConfirm: async () => {
        await apiClient.post(`${base}/${item.id}/${isLive(item) ? 'archive' : 'publish'}`, {});
        await done(isLive(item) ? 'Taken off the website.' : 'Published.');
      },
    });

  const row = (
    item: { id: string; title: string; slug: string; status: ContentPublicationStatus },
    detail: ReactNode,
    base: string,
    edit: () => void,
  ) => (
    <li key={item.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-6 md:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span dir="auto" className="font-semibold">{item.title}</span>
          <Status value={item.status} />
        </p>
        <p className="text-sm text-ink-2">{detail}</p>
      </div>
      <div className="flex flex-wrap gap-1">
        {isLive(item) && <Link href={`${base}/${item.slug}`} className={quiet}>View</Link>}
        <button type="button" onClick={edit} aria-label={`Edit ${item.title}`} className={quiet}>Edit</button>
        {canPublish && <button type="button" onClick={() => confirmVisibility(item, base)} className={quiet}>{isLive(item) ? 'Take off' : 'Publish'}</button>}
        {canPublish && <button type="button" onClick={() => confirmRemove(item.title, `${base}/${item.id}`)} aria-label={`Delete ${item.title}`} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft">Delete</button>}
      </div>
    </li>
  );
  const listClass = 'divide-y divide-line rounded-xl border border-line bg-surface';

  return (
    <>
      <PageHeading title="Blog and resources" description="Articles and free study material on the public website.">
        <button
          type="button"
          onClick={() => setEditing({ kind: tab === 'posts' ? 'post' : tab === 'resources' ? 'resource' : 'category' })}
          className="btn-brand-primary rounded-lg px-4 py-2 text-sm"
        >
          {tab === 'posts' ? 'New article' : tab === 'resources' ? 'New resource' : 'New category'}
        </button>
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <Tabs
        label="Content"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'posts', name: 'Articles', count: posts?.length },
          { id: 'resources', name: 'Resources', count: resources.length },
          { id: 'categories', name: 'Categories', count: categories.length },
        ]}
      />
      {!posts ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : tab === 'posts' ? (
        posts.length === 0 ? (
          <EmptyState title="No articles yet" />
        ) : (
          <ul className={listClass}>
            {posts.map((post) =>
              row(post, [post.authorName, formatDate(post.publishedAt ?? post.updatedAt), post.categories.join(', ')].filter(Boolean).join(', '), '/blog', () => setEditing({ kind: 'post', item: post })),
            )}
          </ul>
        )
      ) : tab === 'resources' ? (
        resources.length === 0 ? (
          <EmptyState title="No resources yet" />
        ) : (
          <ul className={listClass}>
            {resources.map((item) =>
              row(
                item,
                [
                  RESOURCE_TYPES.find((type) => type.value === item.resourceType)?.label,
                  item.category,
                  item.accessType === ResourceAccessType.MEMBERS_ONLY && 'needs an account',
                ].filter(Boolean).join(', '),
                '/resources',
                () => setEditing({ kind: 'resource', item }),
              ),
            )}
          </ul>
        )
      ) : categories.length === 0 ? (
        <EmptyState title="No categories yet" />
      ) : (
        <ul className={listClass}>
          {categories.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
              <p><span dir="auto" className="font-semibold">{item.name}</span><span dir="auto" className="block text-sm text-ink-2">{item.description}</span></p>
              {canPublish && <button type="button" onClick={() => confirmRemove(item.name, `/blog/admin/categories/${item.id}`)} aria-label={`Delete ${item.name}`} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft">Delete</button>}
            </li>
          ))}
        </ul>
      )}

      {editing?.kind === 'post' && (
        <RecordForm
          title={editing.item ? 'Edit article' : 'New article'}
          fields={POST_FIELDS}
          initial={{
            title: editing.item?.title ?? '',
            excerpt: editing.item?.excerpt ?? '',
            content: editing.item?.content ?? '',
            coverImage: editing.item?.coverImage ?? '',
            categories: editing.item?.categories.join(', ') ?? '',
            tags: editing.item?.tags.join(', ') ?? '',
          }}
          submitLabel={editing.item ? 'Save changes' : 'Save draft'}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const body = {
              title: text(values.title),
              excerpt: text(values.excerpt),
              content: text(values.content),
              coverImage: text(values.coverImage),
              categories: list(values.categories),
              tags: list(values.tags),
            };
            if (editing.item) await apiClient.patch(`/blog/${editing.item.id}`, body);
            else await apiClient.post('/blog', body);
            await done(editing.item ? 'Article changed.' : draftSaved);
          }}
        />
      )}
      {editing?.kind === 'resource' && (
        <RecordForm
          title={editing.item ? 'Edit resource' : 'New resource'}
          fields={RESOURCE_FIELDS}
          initial={{
            title: editing.item?.title ?? '',
            description: editing.item?.description ?? '',
            resourceType: editing.item?.resourceType ?? ResourceType.DOCUMENT,
            accessType: editing.item?.accessType ?? ResourceAccessType.PUBLIC,
            link: editing.item?.fileUrl || editing.item?.externalUrl || '',
            category: editing.item?.category ?? '',
            tags: editing.item?.tags.join(', ') ?? '',
          }}
          submitLabel={editing.item ? 'Save changes' : 'Save draft'}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const isFile = [ResourceType.DOCUMENT, ResourceType.PDF, ResourceType.TEMPLATE].includes(values.resourceType as ResourceType);
            const body = {
              title: text(values.title),
              description: text(values.description),
              resourceType: values.resourceType,
              accessType: values.accessType,
              fileUrl: isFile ? text(values.link) : '',
              externalUrl: isFile ? '' : text(values.link),
              category: text(values.category),
              tags: list(values.tags),
            };
            if (editing.item) await apiClient.patch(`/resources/${editing.item.id}`, body);
            else await apiClient.post('/resources', body);
            await done(editing.item ? 'Resource changed.' : draftSaved);
          }}
        />
      )}
      {editing?.kind === 'category' && (
        <RecordForm
          title="New category"
          fields={[
            { name: 'name', label: 'Name', required: true, minLength: 2, maxLength: 100 },
            { name: 'description', label: 'Description', maxLength: 500 },
          ]}
          initial={{ name: '', description: '' }}
          submitLabel="Add category"
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            await apiClient.post('/blog/admin/categories', { name: text(values.name), description: optional(values.description) });
            await done('Category added.');
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}

export default function AdminContentPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <ContentLibrary />
    </Page>
  );
}
