"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  UserRole,
  type IAnnouncement,
  type IBatch,
  type ICourse,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog, type Confirmation } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { RecordForm, optional, text } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

const AUDIENCES = [
  { value: AnnouncementAudience.ALL, label: 'Everyone with an account' },
  { value: AnnouncementAudience.PUBLIC, label: 'Everyone, also without signing in' },
  { value: AnnouncementAudience.STUDENTS, label: 'Students' },
  { value: AnnouncementAudience.TEACHERS, label: 'Teachers' },
  { value: AnnouncementAudience.GUARDIANS, label: 'Guardians' },
  { value: AnnouncementAudience.ADMINS, label: 'Office' },
  { value: AnnouncementAudience.COURSE, label: 'One course' },
  { value: AnnouncementAudience.BATCH, label: 'One batch' },
];

const formatTime = (value: string | Date) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const toIso = (value: string | undefined) => (value ? new Date(value).toISOString() : undefined);

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<IAnnouncement[] | null>(null);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [writing, setWriting] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(
    () => apiClient.get<IAnnouncement[]>('/announcements').then((list) => setItems(list ?? [])),
    [],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      load(),
      apiClient.get<ICourse[]>('/courses?limit=100').then((list) => active && setCourses(list ?? [])),
      apiClient.get<IBatch[]>('/batches?limit=100').then((list) => active && setBatches(list ?? [])),
    ]).catch((err: Error) => {
      if (!active) return;
      setItems((current) => current ?? []);
      setNotice({ type: 'error', text: err.message });
    });
    return () => {
      active = false;
    };
  }, [load]);

  const ask = (confirm: Omit<Confirmation, 'onConfirm'>, request: () => Promise<unknown>, message: string) =>
    setConfirmation({
      ...confirm,
      onConfirm: async () => {
        await request();
        await load();
        setNotice({ type: 'success', text: message });
      },
    });

  const audienceOf = ({ audience }: IAnnouncement) =>
    audience?.audienceType === AnnouncementAudience.BATCH
      ? batches.find((batch) => batch._id === audience.targetBatchId)?.batchName ?? 'One batch'
      : audience?.audienceType === AnnouncementAudience.COURSE
        ? courses.find((course) => course._id === audience.targetCourseId)?.title ?? 'One course'
        : AUDIENCES.find((option) => option.value === audience?.audienceType)?.label ?? 'Chosen people';

  const link = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';

  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <PageHeading title="Announcements" description="Write to the whole academy, one role, one course or one batch.">
        <button type="button" onClick={() => setWriting(true)} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
          New announcement
        </button>
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}

      {!items ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading announcements" /></div>
      ) : items.length === 0 ? (
        <EmptyState title="No announcements yet" description="Published announcements also reach people as a notification." />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {items.map((item) => (
            <li key={item._id} className="flex flex-col gap-2 px-4 py-3.5 lg:flex-row lg:items-center lg:gap-6">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {item.title}
                  {item.priority !== AnnouncementPriority.NORMAL && (
                    <span className="ms-2 text-sm font-medium text-warn">{label(item.priority)}</span>
                  )}
                </p>
                <p className="line-clamp-1 text-sm text-ink-2">{item.summary || item.body}</p>
              </div>
              <div className="text-sm text-ink-2 lg:w-60">
                <p>{audienceOf(item)}</p>
                <p>
                  {item.status === AnnouncementStatus.SCHEDULED && item.publishAt
                    ? `Goes out ${formatTime(item.publishAt)}`
                    : formatTime(item.publishAt ?? item.createdAt)}
                </p>
              </div>
              <div className="-mx-2 flex items-center gap-1 lg:mx-0 lg:w-64 lg:justify-end">
                <span className="mx-2"><Status value={item.status} /></span>
                {(item.status === AnnouncementStatus.DRAFT || item.status === AnnouncementStatus.SCHEDULED) && (
                  <button
                    type="button"
                    className={link}
                    onClick={() =>
                      ask(
                        { title: 'Publish now', body: `${item.title} goes to: ${audienceOf(item)}.`, confirmLabel: 'Publish now' },
                        () => apiClient.post(`/announcements/${item._id}/publish`),
                        'Announcement published.',
                      )
                    }
                  >
                    Publish
                  </button>
                )}
                {item.status === AnnouncementStatus.PUBLISHED && (
                  <button
                    type="button"
                    className={link}
                    onClick={() =>
                      ask(
                        { title: 'Archive announcement', body: 'People will no longer see it in their list.', confirmLabel: 'Archive' },
                        () => apiClient.post(`/announcements/${item._id}/archive`),
                        'Announcement archived.',
                      )
                    }
                  >
                    Archive
                  </button>
                )}
                <button
                  type="button"
                  className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft"
                  onClick={() =>
                    ask(
                      { title: 'Delete announcement', body: `${item.title} will be deleted. This cannot be undone.`, confirmLabel: 'Delete', destructive: true },
                      () => apiClient.delete(`/announcements/${item._id}`),
                      'Announcement deleted.',
                    )
                  }
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {writing && (
        <RecordForm
          title="New announcement"
          submitLabel="Save announcement"
          fields={[
            { name: 'title', label: 'Title', required: true, minLength: 3, maxLength: 300 },
            { name: 'body', label: 'Message', type: 'textarea', required: true, minLength: 5 },
            { name: 'summary', label: 'One-line summary', maxLength: 500, hint: 'Shown in lists. Leave empty to use the message.' },
            { name: 'audience', label: 'Who gets it', type: 'select', required: true, half: true, options: AUDIENCES },
            {
              name: 'target',
              label: 'Course or batch',
              type: 'select',
              half: true,
              emptyLabel: 'Not needed',
              options: (values) =>
                values.audience === AnnouncementAudience.COURSE
                  ? courses.map((course) => ({ value: course._id, label: course.title }))
                  : values.audience === AnnouncementAudience.BATCH
                    ? batches.map((batch) => ({ value: batch._id, label: `${batch.batchName} (${batch.batchCode})` }))
                    : [],
            },
            { name: 'priority', label: 'Priority', type: 'select', required: true, half: true, options: Object.values(AnnouncementPriority).map((value) => ({ value, label: label(value) })) },
            {
              name: 'when',
              label: 'Publish',
              type: 'select',
              required: true,
              half: true,
              options: [
                { value: 'now', label: 'Now' },
                { value: 'later', label: 'At the time below' },
                { value: 'draft', label: 'Keep as draft' },
              ],
            },
            { name: 'publishAt', label: 'Publish time', type: 'datetime-local', half: true },
            { name: 'expiresAt', label: 'Hide after', type: 'datetime-local', half: true },
          ]}
          initial={{ title: '', body: '', summary: '', audience: AnnouncementAudience.ALL, target: '', priority: AnnouncementPriority.NORMAL, when: 'now', publishAt: '', expiresAt: '' }}
          onClose={() => setWriting(false)}
          onSubmit={async (values) => {
            const target = optional(values.target);
            const publishAt = toIso(optional(values.publishAt));
            const batch = batches.find((entry) => entry._id === target);
            if (values.audience === AnnouncementAudience.COURSE && !courses.some((course) => course._id === target)) {
              throw new Error('Choose the course that gets this announcement.');
            }
            if (values.audience === AnnouncementAudience.BATCH && !batch) {
              throw new Error('Choose the batch that gets this announcement.');
            }
            if (values.when === 'later' && !publishAt) throw new Error('Choose when to publish it.');
            await apiClient.post('/announcements', {
              title: text(values.title),
              body: text(values.body),
              summary: optional(values.summary),
              priority: values.priority,
              audienceType: values.audience,
              targetCourseId: values.audience === AnnouncementAudience.COURSE ? target : batch?.courseId,
              targetBatchId: batch?._id,
              publishAt: values.when === 'later' ? publishAt : undefined,
              expiresAt: toIso(optional(values.expiresAt)),
              status:
                values.when === 'now'
                  ? AnnouncementStatus.PUBLISHED
                  : values.when === 'later'
                    ? AnnouncementStatus.SCHEDULED
                    : AnnouncementStatus.DRAFT,
            });
            setWriting(false);
            await load();
            setNotice({
              type: 'success',
              text: values.when === 'now' ? 'Announcement published.' : values.when === 'later' ? 'Announcement scheduled.' : 'Draft saved.',
            });
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </Page>
  );
}
