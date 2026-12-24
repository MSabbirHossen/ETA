"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  ClassPlatform,
  ClassStatus,
  LessonStatus,
  LessonType,
  LessonVisibility,
  MaterialType,
  type IBatch,
  type IClassSession,
  type ICourse,
  type ILearningMaterial,
  type ILesson,
  type IModule,
  type IUser,
} from '@eta/types';
import { ETALoader } from '../brand/ETALoader';
import { ConfirmDialog, type Confirmation } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import {
  RecordForm,
  dateFromToday,
  optional,
  text,
  toTimeInput,
  type FormField,
  type FormValues,
} from '../ui/RecordForm';
import { Status } from '../ui/Status';
import { Tabs } from '../ui/Tabs';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';

type Tab = 'classes' | 'lessons' | 'materials';
type Editing =
  | { kind: 'class'; item?: IClassSession }
  | { kind: 'lesson'; item?: ILesson }
  | { kind: 'material'; item?: ILearningMaterial };

interface TeachingProps {
  title: string;
  description: string;
  /** The office sees every course and chooses the teacher; a teacher sees their own */
  office?: boolean;
}

const optionsOf = (values: string[]) => values.map((value) => ({ value, label: label(value) }));
const formatTime = (session: IClassSession) => {
  const start = new Date(session.scheduledStart);
  const end = new Date(session.scheduledEnd);
  const day = start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  return `${day}, ${start.toLocaleTimeString(undefined, time)} to ${end.toLocaleTimeString(undefined, time)}`;
};

export function Teaching({ title, description, office = false }: TeachingProps) {
  const [tab, setTab] = useState<Tab>('classes');
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [modules, setModules] = useState<IModule[]>([]);
  const [teachers, setTeachers] = useState<IUser[]>([]);
  const [classes, setClasses] = useState<IClassSession[]>([]);
  const [lessons, setLessons] = useState<ILesson[]>([]);
  const [materials, setMaterials] = useState<ILearningMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [showPast, setShowPast] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const load = useCallback(() => {
    const own = office ? '?limit=100' : '?limit=100&mine=true';
    return Promise.all([
      apiClient.get<ICourse[]>(`/courses${own}`),
      apiClient.get<IBatch[]>(`/batches${own}`),
      apiClient.get<IModule[]>('/modules'),
      apiClient.get<IClassSession[]>('/classes'),
      apiClient.get<ILesson[]>('/lessons'),
      apiClient.get<ILearningMaterial[]>('/materials'),
      office ? apiClient.get<IUser[]>('/users?limit=100&role=teacher') : Promise.resolve([]),
    ]).then(([courseList, batchList, moduleList, classList, lessonList, materialList, teacherList]) => {
      setCourses(courseList ?? []);
      setBatches(batchList ?? []);
      setModules(moduleList ?? []);
      setClasses(classList ?? []);
      setLessons(lessonList ?? []);
      setMaterials(materialList ?? []);
      setTeachers(teacherList ?? []);
      setNow(Date.now());
    });
  }, [office]);

  useEffect(() => {
    let active = true;
    load()
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  const saved = async (message: string) => {
    setEditing(null);
    await load();
    setNotice({ type: 'success', text: message });
  };
  const save = (path: string, id: string | undefined, body: object) =>
    id ? apiClient.patch(`${path}/${id}`, body) : apiClient.post(path, body);

  const courseTitle = (id?: string | null) => courses.find((course) => course._id === id)?.title ?? '';
  const batchName = (id: string) => batches.find((batch) => batch._id === id)?.batchName ?? '';
  const moduleTitle = (id?: string | null) => modules.find((item) => item._id === id)?.title ?? '';

  const isPast = (session: IClassSession) =>
    session.status === ClassStatus.COMPLETED ||
    session.status === ClassStatus.CANCELLED ||
    new Date(session.scheduledEnd).getTime() < now;
  const time = (session: IClassSession) => new Date(session.scheduledStart).getTime();
  const upcoming = classes.filter((session) => !isPast(session)).sort((a, b) => time(a) - time(b));
  const past = classes.filter(isPast).sort((a, b) => time(b) - time(a));
  const shown = showPast ? past : upcoming;

  function buildForm(current: Editing): {
    title: string;
    fields: FormField[];
    initial: FormValues;
    submitLabel: string;
    onSubmit: (values: FormValues) => Promise<void>;
  } {
    const verb = current.item ? 'Edit' : 'Add';
    if (current.kind === 'class') {
      const item = current.item;
      return {
        title: item ? 'Edit class' : 'Schedule a class',
        submitLabel: item ? 'Save class' : 'Schedule class',
        fields: [
          { name: 'title', label: 'Topic', required: true, minLength: 2, maxLength: 200 },
          { name: 'courseId', label: 'Course', type: 'select', required: true, half: true, options: courses.map((course) => ({ value: course._id, label: course.title })), resets: ['batchId'] },
          { name: 'batchId', label: 'Batch', type: 'select', required: true, half: true, options: (values) => batches.filter((batch) => batch.courseId === values.courseId).map((batch) => ({ value: batch._id, label: batch.batchName })) },
          ...(office
            ? [{ name: 'teacherId', label: 'Teacher', type: 'select' as const, required: true, options: teachers.map((teacher) => ({ value: teacher._id, label: teacher.name })) }]
            : []),
          { name: 'start', label: 'Starts', type: 'datetime-local', required: true, half: true },
          { name: 'end', label: 'Ends', type: 'datetime-local', required: true, half: true },
          { name: 'platform', label: 'Where', type: 'select', required: true, half: true, options: optionsOf(Object.values(ClassPlatform)) },
          { name: 'meetingUrl', label: 'Meeting link', type: 'url', half: true },
          ...(item
            ? [
                { name: 'status', label: 'Status', type: 'select' as const, required: true, half: true, options: optionsOf(Object.values(ClassStatus)) },
                { name: 'recordingUrl', label: 'Recording link', type: 'url' as const, half: true },
              ]
            : []),
          { name: 'description', label: 'Notes for students', type: 'textarea', maxLength: 2000 },
        ],
        initial: {
          title: item?.title ?? '',
          courseId: item?.courseId ?? (courses.length === 1 ? courses[0]._id : ''),
          batchId: item?.batchId ?? '',
          teacherId: item?.teacherId ?? '',
          start: item ? toTimeInput(item.scheduledStart) : `${dateFromToday(1)}T10:00`,
          end: item ? toTimeInput(item.scheduledEnd) : `${dateFromToday(1)}T11:00`,
          platform: item?.platform ?? ClassPlatform.GOOGLE_MEET,
          meetingUrl: item?.meetingUrl ?? '',
          recordingUrl: item?.recordingUrl ?? '',
          status: item?.status ?? ClassStatus.SCHEDULED,
          description: item?.description ?? '',
        },
        onSubmit: async (values) => {
          await save('/classes', item?._id, {
            title: text(values.title),
            courseId: values.courseId,
            batchId: values.batchId,
            teacherId: optional(values.teacherId),
            scheduledStart: new Date(text(values.start)).toISOString(),
            scheduledEnd: new Date(text(values.end)).toISOString(),
            timezone: item?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
            platform: values.platform,
            meetingUrl: optional(values.meetingUrl) ?? null,
            description: optional(values.description) ?? null,
            ...(item && { status: values.status, recordingUrl: optional(values.recordingUrl) ?? null }),
          });
          await saved(item ? 'Class saved.' : 'Class scheduled. Students of the batch can see it now.');
        },
      };
    }
    if (current.kind === 'lesson') {
      const item = current.item;
      return {
        title: `${verb} lesson`,
        submitLabel: 'Save lesson',
        fields: [
          { name: 'moduleId', label: 'Module', type: 'select', required: true, options: modules.map((entry) => ({ value: entry._id, label: courseTitle(entry.courseId) ? `${courseTitle(entry.courseId)}: ${entry.title}` : entry.title })) },
          { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 200 },
          { name: 'lessonType', label: 'Type', type: 'select', required: true, half: true, options: optionsOf(Object.values(LessonType)) },
          { name: 'sequenceOrder', label: 'Position in the module', type: 'number', required: true, half: true, min: 1 },
          { name: 'videoUrl', label: 'Video link', type: 'url', half: true },
          { name: 'minutes', label: 'Length in minutes', type: 'number', half: true, min: 1, max: 1440 },
          { name: 'description', label: 'Summary', type: 'textarea', maxLength: 2000 },
          { name: 'bodyContent', label: 'Lesson text', type: 'textarea' },
          { name: 'status', label: 'Status', type: 'select', required: true, half: true, options: optionsOf(Object.values(LessonStatus)) },
          { name: 'visibility', label: 'Who can see it', type: 'select', required: true, half: true, options: [
            { value: LessonVisibility.ENROLLMENT_ONLY, label: 'Enrolled students' },
            { value: LessonVisibility.PUBLIC, label: 'Everyone' },
            { value: LessonVisibility.PRIVATE, label: 'Staff only' },
          ] },
        ],
        initial: {
          moduleId: item?.moduleId ?? '',
          title: item?.title ?? '',
          lessonType: item?.lessonType ?? LessonType.VIDEO,
          sequenceOrder: String(item?.sequenceOrder ?? 1),
          videoUrl: item?.videoUrl ?? '',
          minutes: item?.estimatedDurationMinutes ? String(item.estimatedDurationMinutes) : '',
          description: item?.description ?? '',
          bodyContent: item?.bodyContent ?? '',
          status: item?.status ?? LessonStatus.PUBLISHED,
          visibility: item?.visibility ?? LessonVisibility.ENROLLMENT_ONLY,
        },
        onSubmit: async (values) => {
          await save('/lessons', item?._id, {
            moduleId: values.moduleId,
            title: text(values.title),
            lessonType: values.lessonType,
            sequenceOrder: Number(values.sequenceOrder),
            videoUrl: optional(values.videoUrl) ?? null,
            estimatedDurationMinutes: text(values.minutes) ? Number(values.minutes) : null,
            description: optional(values.description) ?? null,
            bodyContent: optional(values.bodyContent) ?? null,
            status: values.status,
            visibility: values.visibility,
          });
          await saved('Lesson saved.');
        },
      };
    }
    const item = current.item;
    return {
      title: `${verb} material`,
      submitLabel: 'Save material',
      fields: [
        { name: 'lessonId', label: 'Lesson', type: 'select', required: true, options: lessons.map((lesson) => ({ value: lesson._id, label: lesson.title })) },
        { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 200 },
        { name: 'type', label: 'Type', type: 'select', required: true, half: true, options: optionsOf(Object.values(MaterialType)) },
        { name: 'url', label: 'Link', type: 'url', required: true, half: true, hint: 'Put the file in your cloud drive and paste its link here.' },
        { name: 'description', label: 'Description', type: 'textarea', maxLength: 1000 },
      ],
      initial: {
        lessonId: item?.lessonId ?? '',
        title: item?.title ?? '',
        type: item?.type ?? MaterialType.PDF,
        url: item?.url ?? '',
        description: item?.description ?? '',
      },
      onSubmit: async (values) => {
        await save('/materials', item?._id, {
          lessonId: values.lessonId,
          title: text(values.title),
          type: values.type,
          url: text(values.url),
          description: optional(values.description) ?? null,
        });
        await saved('Material saved.');
      },
    };
  }

  const askCancel = (session: IClassSession) =>
    setConfirmation({
      title: 'Cancel this class',
      body: `${session.title} on ${formatTime(session)} will show as cancelled to the batch.`,
      confirmLabel: 'Cancel class',
      destructive: true,
      onConfirm: async () => {
        await apiClient.post(`/classes/${session._id}/cancel`, {});
        await saved('Class cancelled.');
      },
    });

  const link = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised';
  const list = 'divide-y divide-line rounded-xl border border-line bg-surface';
  const rowClass = 'flex flex-col gap-2 px-4 py-3.5 md:flex-row md:items-center md:gap-6';
  const add: Record<Tab, { name: string; ready: boolean; start: Editing }> = {
    classes: { name: 'Schedule a class', ready: batches.length > 0, start: { kind: 'class' } },
    lessons: { name: 'Add lesson', ready: modules.length > 0, start: { kind: 'lesson' } },
    materials: { name: 'Add material', ready: lessons.length > 0, start: { kind: 'material' } },
  };
  const form = editing && buildForm(editing);

  return (
    <>
      <PageHeading title={title} description={description}>
        <button
          type="button"
          disabled={!add[tab].ready}
          onClick={() => setEditing(add[tab].start)}
          className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50"
        >
          {add[tab].name}
        </button>
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <Tabs
        label="Section"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'classes', name: 'Classes', count: upcoming.length },
          { id: 'lessons', name: 'Lessons', count: lessons.length },
          { id: 'materials', name: 'Materials', count: materials.length },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading classes" /></div>
      ) : tab === 'classes' ? (
        <>
          <div className="flex gap-1">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={showPast === value}
                onClick={() => setShowPast(value)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  showPast === value ? 'bg-brand-soft text-accent' : 'text-ink-2 hover:bg-raised'
                }`}
              >
                {value ? `Past (${past.length})` : `Upcoming (${upcoming.length})`}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <EmptyState
              title={showPast ? 'No past classes' : 'No classes coming up'}
              description={
                batches.length > 0
                  ? undefined
                  : office
                    ? 'Add a batch under Courses and batches first.'
                    : 'The office has not assigned you to a batch yet.'
              }
            />
          ) : (
            <ul className={list}>
              {shown.map((session) => (
                <li key={session._id} className={rowClass}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{session.title}</p>
                    <p className="text-sm text-ink-2">
                      {[courseTitle(session.courseId), batchName(session.batchId), office && teachers.find((teacher) => teacher._id === session.teacherId)?.name]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <p className="text-sm text-ink-2">{formatTime(session)}</p>
                  <div className="-mx-2 flex flex-wrap items-center gap-1 md:mx-0">
                    <span className="mx-2">
                      <Status value={!showPast || session.status === ClassStatus.CANCELLED ? session.status : ClassStatus.COMPLETED} />
                    </span>
                    {!showPast && session.meetingUrl && (
                      <a href={session.meetingUrl} target="_blank" rel="noreferrer" className={link}>Join</a>
                    )}
                    {showPast && session.recordingUrl && (
                      <a href={session.recordingUrl} target="_blank" rel="noreferrer" className={link}>Recording</a>
                    )}
                    <button type="button" className={link} onClick={() => setEditing({ kind: 'class', item: session })}>Edit</button>
                    {!showPast && (
                      <button type="button" className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft" onClick={() => askCancel(session)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : tab === 'lessons' ? (
        lessons.length === 0 ? (
          <EmptyState
            title="No lessons yet"
            description={modules.length > 0 ? 'Add the first lesson to a module.' : 'The office adds subjects and modules under Courses and batches. Lessons go inside them.'}
          />
        ) : (
          <ul className={list}>
            {lessons.map((lesson) => (
              <li key={lesson._id} className={rowClass}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{lesson.title}</p>
                  <p className="text-sm text-ink-2">
                    {[courseTitle(lesson.courseId), moduleTitle(lesson.moduleId)].filter(Boolean).join(', ')}
                  </p>
                </div>
                <p className="text-sm text-ink-2">
                  {label(lesson.lessonType)}
                  {lesson.estimatedDurationMinutes ? `, ${lesson.estimatedDurationMinutes} min` : ''}
                </p>
                <div className="flex items-center justify-between gap-3">
                  <Status value={lesson.status} />
                  <button type="button" className={link} onClick={() => setEditing({ kind: 'lesson', item: lesson })}>Edit</button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : materials.length === 0 ? (
        <EmptyState
          title="No materials yet"
          description={lessons.length > 0 ? 'Add slides, documents or links to a lesson.' : 'Add a lesson first. Materials belong to a lesson.'}
        />
      ) : (
        <ul className={list}>
          {materials.map((material) => (
            <li key={material._id} className={rowClass}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{material.title}</p>
                <p className="text-sm text-ink-2">
                  {[label(material.type), lessons.find((lesson) => lesson._id === material.lessonId)?.title].filter(Boolean).join(', ')}
                </p>
              </div>
              <div className="-mx-2 flex gap-1 md:mx-0">
                <a href={material.url} target="_blank" rel="noreferrer" className={link}>Open</a>
                <button type="button" className={link} onClick={() => setEditing({ kind: 'material', item: material })}>Edit</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form && editing && (
        <RecordForm key={editing.kind + (editing.item?._id ?? 'new')} {...form} onClose={() => setEditing(null)} />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </>
  );
}
