"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  BatchStatus,
  CourseLevel,
  CourseStatus,
  CourseVisibility,
  EnrollmentStatus,
  ModuleStatus,
  ProgramStatus,
  UserRole,
  type IBatch,
  type ICourse,
  type IEnrollment,
  type IModule,
  type IProgram,
  type ISubject,
  type IUser,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import type { Person } from '../../../components/ui/PersonPicker';
import {
  RecordForm,
  dateFromToday,
  optional,
  people,
  text,
  toDateInput,
  type FormField,
  type FormValues,
} from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { Tabs } from '../../../components/ui/Tabs';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

type Tab = 'courses' | 'batches' | 'syllabus' | 'enrollments' | 'programs';
type Editing =
  | { kind: 'program'; item?: IProgram }
  | { kind: 'course'; item?: ICourse }
  | { kind: 'batch'; item?: IBatch }
  | { kind: 'subject'; item?: ISubject }
  | { kind: 'module'; item?: IModule; subjectId?: string }
  | { kind: 'enrollment'; item?: IEnrollment };

const optionsOf = (values: object) =>
  Object.values(values).map((value) => ({ value: String(value), label: label(String(value)) }));
const dayStart = (value: FormValues[string]) => new Date(`${text(value)}T00:00:00`).toISOString();
const dayEnd = (value: FormValues[string]) => new Date(`${text(value)}T23:59:59`).toISOString();
const formatDay = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });

const ADD: Record<Tab, { kind: Editing['kind']; name: string }> = {
  courses: { kind: 'course', name: 'Add course' },
  batches: { kind: 'batch', name: 'Add batch' },
  syllabus: { kind: 'subject', name: 'Add subject' },
  enrollments: { kind: 'enrollment', name: 'Enrol a student' },
  programs: { kind: 'program', name: 'Add program' },
};

export default function AdminAcademicPage() {
  const [tab, setTab] = useState<Tab>('courses');
  const [programs, setPrograms] = useState<IProgram[]>([]);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [enrollments, setEnrollments] = useState<IEnrollment[]>([]);
  const [names, setNames] = useState<Record<string, Person>>({});
  const [subjects, setSubjects] = useState<ISubject[]>([]);
  const [modules, setModules] = useState<IModule[]>([]);
  const [syllabusCourseId, setSyllabusCourseId] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        apiClient.get<IProgram[]>('/programs?limit=100'),
        apiClient.get<ICourse[]>('/courses?limit=100'),
        apiClient.get<IBatch[]>('/batches?limit=100'),
        apiClient.get<IEnrollment[]>('/enrollments?limit=100'),
        apiClient.get<IUser[]>('/users?limit=100&role=teacher'),
      ]).then(([programList, courseList, batchList, enrollmentList, teachers]) => {
        setPrograms(programList ?? []);
        setCourses(courseList ?? []);
        setBatches(batchList ?? []);
        setEnrollments(enrollmentList ?? []);
        setNames(Object.fromEntries((teachers ?? []).map((user) => [user._id, user])));
        setSyllabusCourseId((current) => current || (courseList?.[0]?._id ?? ''));
      }),
    [],
  );

  useEffect(() => {
    let active = true;
    load()
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  const loadSyllabus = useCallback(async (courseId: string) => {
    const [subjectList, moduleList] = await Promise.all([
      apiClient.get<ISubject[]>(`/subjects?courseId=${courseId}`),
      apiClient.get<IModule[]>(`/modules?courseId=${courseId}`),
    ]);
    return { subjectList: subjectList ?? [], moduleList: moduleList ?? [] };
  }, []);

  useEffect(() => {
    if (!syllabusCourseId) return;
    let active = true;
    loadSyllabus(syllabusCourseId)
      .then(({ subjectList, moduleList }) => {
        if (!active) return;
        setSubjects(subjectList);
        setModules(moduleList);
      })
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }));
    return () => {
      active = false;
    };
  }, [syllabusCourseId, loadSyllabus]);

  const personOf = (id: string): Person => names[id] ?? { _id: id, name: 'Unknown teacher' };
  const courseTitle = (id?: string | null) => courses.find((course) => course._id === id)?.title ?? 'Unknown course';
  const teacherNames = (ids: string[] = []) => ids.map((id) => personOf(id).name).join(', ') || 'No teacher yet';
  const courseOptions = courses.map((course) => ({ value: course._id, label: `${course.title} (${course.code})` }));

  const saved = async (message: string) => {
    setEditing(null);
    setNotice({ type: 'success', text: message });
    await load();
    if (syllabusCourseId) {
      const { subjectList, moduleList } = await loadSyllabus(syllabusCourseId);
      setSubjects(subjectList);
      setModules(moduleList);
    }
  };
  const save = (path: string, id: string | undefined, body: object) =>
    id ? apiClient.patch(`${path}/${id}`, body) : apiClient.post(path, body);

  const form = editing && buildForm(editing);

  function buildForm(current: Editing): {
    title: string;
    fields: FormField[];
    initial: FormValues;
    submitLabel: string;
    onSubmit: (values: FormValues) => Promise<void>;
  } {
    const verb = current.item ? 'Edit' : 'Add';
    switch (current.kind) {
      case 'program':
        return {
          title: `${verb} program`,
          submitLabel: 'Save program',
          fields: [
            { name: 'name', label: 'Name', required: true, minLength: 2, maxLength: 150 },
            { name: 'shortDescription', label: 'Description', type: 'textarea', required: true, minLength: 5, maxLength: 500 },
            { name: 'category', label: 'Subject area', half: true, maxLength: 100 },
            { name: 'duration', label: 'Length', half: true, maxLength: 100, hint: 'For example 6 months' },
            { name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(ProgramStatus), hint: 'Only active programs can be applied to.' },
          ],
          initial: {
            name: current.item?.name ?? '',
            shortDescription: current.item?.shortDescription ?? '',
            category: current.item?.category ?? '',
            duration: current.item?.duration ?? '',
            status: current.item?.status ?? ProgramStatus.ACTIVE,
          },
          onSubmit: async (values) => {
            await save('/programs', current.item?._id, {
              name: text(values.name),
              shortDescription: text(values.shortDescription),
              category: optional(values.category) ?? null,
              duration: optional(values.duration) ?? null,
              status: values.status,
            });
            await saved('Program saved.');
          },
        };
      case 'course':
        return {
          title: `${verb} course`,
          submitLabel: 'Save course',
          fields: [
            { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 200 },
            { name: 'code', label: 'Code', required: true, half: true, minLength: 2, maxLength: 50, hint: 'For example WEB-101' },
            { name: 'programId', label: 'Program', type: 'select', half: true, emptyLabel: 'No program', options: programs.map((program) => ({ value: program._id, label: program.name })), hint: 'Applicants find a course through its program.' },
            { name: 'description', label: 'Description', type: 'textarea', required: true, minLength: 5 },
            { name: 'level', label: 'Level', type: 'select', required: true, half: true, options: optionsOf(CourseLevel) },
            { name: 'estimatedStudyHours', label: 'Study hours', type: 'number', half: true, min: 1 },
            { name: 'duration', label: 'Length', half: true, maxLength: 100, hint: 'For example 12 weeks' },
            { name: 'visibility', label: 'Who can see it', type: 'select', required: true, half: true, options: [
              { value: CourseVisibility.PUBLIC, label: 'Everyone' },
              { value: CourseVisibility.ENROLLMENT_ONLY, label: 'Enrolled students' },
              { value: CourseVisibility.PRIVATE, label: 'Staff only' },
            ] },
            { name: 'teachers', label: 'Teachers', type: 'people', role: UserRole.TEACHER, hint: 'They can teach every batch of this course.' },
            { name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(CourseStatus) },
          ],
          initial: {
            title: current.item?.title ?? '',
            code: current.item?.code ?? '',
            programId: current.item?.programId ?? '',
            description: current.item?.description ?? '',
            level: current.item?.level ?? CourseLevel.BEGINNER,
            estimatedStudyHours: current.item?.estimatedStudyHours ? String(current.item.estimatedStudyHours) : '',
            duration: current.item?.duration ?? '',
            visibility: current.item?.visibility ?? CourseVisibility.PUBLIC,
            teachers: (current.item?.teacherIds ?? []).map(personOf),
            status: current.item?.status ?? CourseStatus.ACTIVE,
          },
          onSubmit: async (values) => {
            await save('/courses', current.item?._id, {
              title: text(values.title),
              code: text(values.code),
              programId: optional(values.programId) ?? null,
              description: text(values.description),
              level: values.level,
              estimatedStudyHours: text(values.estimatedStudyHours) ? Number(values.estimatedStudyHours) : null,
              duration: optional(values.duration) ?? null,
              visibility: values.visibility,
              teacherIds: people(values.teachers),
              status: values.status,
            });
            await saved('Course saved.');
          },
        };
      case 'batch':
        return {
          title: `${verb} batch`,
          submitLabel: 'Save batch',
          fields: [
            { name: 'courseId', label: 'Course', type: 'select', required: true, options: courseOptions },
            { name: 'batchName', label: 'Name', required: true, half: true, minLength: 2, maxLength: 150 },
            { name: 'batchCode', label: 'Code', required: true, half: true, minLength: 2, maxLength: 50 },
            { name: 'enrollmentStart', label: 'Enrolment opens', type: 'date', required: true, half: true },
            { name: 'enrollmentEnd', label: 'Enrolment closes', type: 'date', required: true, half: true },
            { name: 'startDate', label: 'Classes start', type: 'date', required: true, half: true },
            { name: 'endDate', label: 'Classes end', type: 'date', required: true, half: true },
            { name: 'studentLimit', label: 'Places', type: 'number', required: true, half: true, min: 1 },
            { name: 'meetingSchedule', label: 'Class times', half: true, maxLength: 500, hint: 'For example Sunday and Tuesday, 7:00 PM' },
            { name: 'teachers', label: 'Teachers', type: 'people', role: UserRole.TEACHER },
            { name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(BatchStatus) },
          ],
          initial: {
            courseId: current.item?.courseId ?? '',
            batchName: current.item?.batchName ?? '',
            batchCode: current.item?.batchCode ?? '',
            enrollmentStart: current.item ? toDateInput(current.item.enrollmentStart) : dateFromToday(0),
            enrollmentEnd: current.item ? toDateInput(current.item.enrollmentEnd) : dateFromToday(21),
            startDate: current.item ? toDateInput(current.item.startDate) : dateFromToday(28),
            endDate: current.item ? toDateInput(current.item.endDate) : dateFromToday(112),
            studentLimit: String(current.item?.studentLimit ?? 30),
            meetingSchedule: current.item?.meetingSchedule ?? '',
            teachers: (current.item?.teacherIds ?? []).map(personOf),
            status: current.item?.status ?? BatchStatus.UPCOMING,
          },
          onSubmit: async (values) => {
            await save('/batches', current.item?._id, {
              courseId: values.courseId,
              batchName: text(values.batchName),
              batchCode: text(values.batchCode),
              enrollmentStart: dayStart(values.enrollmentStart),
              enrollmentEnd: dayEnd(values.enrollmentEnd),
              startDate: dayStart(values.startDate),
              endDate: dayEnd(values.endDate),
              studentLimit: Number(values.studentLimit),
              meetingSchedule: optional(values.meetingSchedule) ?? null,
              teacherIds: people(values.teachers),
              status: values.status,
            });
            await saved('Batch saved.');
          },
        };
      case 'subject':
        return {
          title: `${verb} subject`,
          submitLabel: 'Save subject',
          fields: [
            { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 150 },
            { name: 'code', label: 'Code', required: true, half: true, minLength: 2, maxLength: 50 },
            { name: 'sequence', label: 'Position', type: 'number', required: true, half: true, min: 0 },
            { name: 'description', label: 'Description', type: 'textarea' },
          ],
          initial: {
            title: current.item?.title ?? '',
            code: current.item?.code ?? '',
            sequence: String(current.item?.sequence ?? subjects.length + 1),
            description: current.item?.description ?? '',
          },
          onSubmit: async (values) => {
            await save('/subjects', current.item?._id, {
              courseId: syllabusCourseId,
              title: text(values.title),
              code: text(values.code),
              sequence: Number(values.sequence),
              description: optional(values.description) ?? null,
            });
            await saved('Subject saved.');
          },
        };
      case 'module': {
        const subjectId = current.item?.subjectId ?? current.subjectId ?? '';
        return {
          title: `${verb} module`,
          submitLabel: 'Save module',
          fields: [
            { name: 'title', label: 'Title', required: true, minLength: 2, maxLength: 200 },
            { name: 'sequence', label: 'Position', type: 'number', required: true, half: true, min: 0 },
            { name: 'status', label: 'Status', type: 'select', required: true, half: true, options: optionsOf(ModuleStatus) },
          ],
          initial: {
            title: current.item?.title ?? '',
            sequence: String(current.item?.sequence ?? modules.filter((item) => item.subjectId === subjectId).length + 1),
            status: current.item?.status ?? ModuleStatus.PUBLISHED,
          },
          onSubmit: async (values) => {
            await save('/modules', current.item?._id, {
              subjectId,
              title: text(values.title),
              sequence: Number(values.sequence),
              status: values.status,
            });
            await saved('Module saved.');
          },
        };
      }
      case 'enrollment':
        if (current.item) {
          const { _id, studentName, status } = current.item;
          return {
            title: `Enrolment of ${studentName ?? 'student'}`,
            submitLabel: 'Save status',
            fields: [{ name: 'status', label: 'Status', type: 'select', required: true, options: optionsOf(EnrollmentStatus) }],
            initial: { status },
            onSubmit: async (values) => {
              await apiClient.patch(`/enrollments/${_id}/status`, { status: values.status });
              await saved('Enrolment saved.');
            },
          };
        }
        return {
          title: 'Enrol a student',
          submitLabel: 'Enrol student',
          fields: [
            { name: 'student', label: 'Student', type: 'person', role: UserRole.STUDENT, required: true },
            { name: 'courseId', label: 'Course', type: 'select', required: true, options: courseOptions, resets: ['batchId'] },
            {
              name: 'batchId',
              label: 'Batch',
              type: 'select',
              required: true,
              options: (values) =>
                batches
                  .filter((batch) => batch.courseId === values.courseId)
                  .map((batch) => ({ value: batch._id, label: `${batch.batchName} (${batch.batchCode})` })),
            },
          ],
          initial: { student: [], courseId: '', batchId: '' },
          onSubmit: async (values) => {
            await apiClient.post('/enrollments', {
              studentId: people(values.student)[0],
              courseId: values.courseId,
              batchId: values.batchId,
              status: EnrollmentStatus.ACTIVE,
            });
            await saved('Student enrolled.');
          },
        };
    }
  }

  const editButton = (next: Editing, name: string) => (
    <button
      type="button"
      onClick={() => setEditing(next)}
      aria-label={`Edit ${name}`}
      className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised"
    >
      Edit
    </button>
  );

  const row = (key: string, title: string, detail: string, extra: string, status: string, edit: Editing) => (
    <li key={key} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-ink-2">{detail}</p>
      </div>
      <p className="text-sm text-ink-2 sm:w-64">{extra}</p>
      <div className="flex items-center justify-between gap-3 sm:w-40 sm:justify-end">
        <Status value={status} />
        {editButton(edit, title)}
      </div>
    </li>
  );
  const listClass = 'divide-y divide-line rounded-xl border border-line bg-surface';
  const canAdd = tab !== 'syllabus' || Boolean(syllabusCourseId);

  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <PageHeading
        title="Courses and batches"
        description="Set up what the academy teaches, who teaches it and who is enrolled."
      >
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => setEditing({ kind: ADD[tab].kind } as Editing)}
          className="btn-brand-primary rounded-lg px-4 py-2 text-sm disabled:opacity-50"
        >
          {ADD[tab].name}
        </button>
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <Tabs
        label="Section"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'courses', name: 'Courses', count: courses.length },
          { id: 'batches', name: 'Batches', count: batches.length },
          { id: 'syllabus', name: 'Syllabus' },
          { id: 'enrollments', name: 'Enrolments', count: enrollments.length },
          { id: 'programs', name: 'Programs', count: programs.length },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading courses" /></div>
      ) : tab === 'courses' ? (
        courses.length ? (
          <ul className={listClass}>
            {courses.map((course) =>
              row(course._id, course.title, `${course.code}, ${label(course.level)}`, teacherNames(course.teacherIds), course.status, { kind: 'course', item: course }),
            )}
          </ul>
        ) : (
          <EmptyState title="No courses yet" description="Add the first course, then open a batch for it." />
        )
      ) : tab === 'batches' ? (
        batches.length ? (
          <ul className={listClass}>
            {batches.map((batch) =>
              row(batch._id, `${batch.batchName} (${batch.batchCode})`, `${courseTitle(batch.courseId)}, ${formatDay(batch.startDate)} to ${formatDay(batch.endDate)}`, teacherNames(batch.teacherIds), batch.status, { kind: 'batch', item: batch }),
            )}
          </ul>
        ) : (
          <EmptyState title="No batches yet" description="A batch is one group of students taking a course together." />
        )
      ) : tab === 'programs' ? (
        programs.length ? (
          <ul className={listClass}>
            {programs.map((program) =>
              row(program._id, program.name, program.shortDescription, program.duration ?? '', program.status, { kind: 'program', item: program }),
            )}
          </ul>
        ) : (
          <EmptyState title="No programs yet" description="A program groups related courses. Applicants choose a program first." />
        )
      ) : tab === 'enrollments' ? (
        enrollments.length ? (
          <ul className={listClass}>
            {enrollments.map((enrollment) =>
              row(enrollment._id, enrollment.studentName ?? 'Deleted account', courseTitle(enrollment.courseId), batches.find((batch) => batch._id === enrollment.batchId)?.batchName ?? '', enrollment.status, { kind: 'enrollment', item: enrollment }),
            )}
          </ul>
        ) : (
          <EmptyState title="No enrolments yet" description="Accepted applicants are enrolled from Admissions, or enrol a student here." />
        )
      ) : courses.length ? (
        <div className="space-y-5">
          <label className="block max-w-md text-sm font-medium">
            Course
            <select
              value={syllabusCourseId}
              onChange={(event) => setSyllabusCourseId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal"
            >
              {courseOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {subjects.length === 0 && (
            <EmptyState
              title="No subjects in this course"
              description="Add a subject, then modules inside it. Lessons are placed in modules."
            />
          )}
          {subjects.map((subject) => (
            <section key={subject._id} className="rounded-xl border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <h2 className="font-semibold">
                  {subject.title} <span className="font-normal text-ink-3">{subject.code}</span>
                </h2>
                <div>
                  {editButton({ kind: 'subject', item: subject }, subject.title)}
                  <button
                    type="button"
                    onClick={() => setEditing({ kind: 'module', subjectId: subject._id })}
                    className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised"
                  >
                    Add module
                  </button>
                </div>
              </div>
              <ol className="divide-y divide-line">
                {modules
                  .filter((item) => item.subjectId === subject._id)
                  .map((item) => (
                    <li key={item._id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 flex-1">{item.title}</span>
                      <Status value={item.status} />
                      {editButton({ kind: 'module', item }, item.title)}
                    </li>
                  ))}
                {!modules.some((item) => item.subjectId === subject._id) && (
                  <li className="px-4 py-3 text-sm text-ink-3">No modules yet</li>
                )}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState title="No courses yet" description="Add a course before writing its syllabus." />
      )}

      {form && editing && (
        <RecordForm key={editing.kind + (editing.item?._id ?? 'new')} {...form} onClose={() => setEditing(null)} />
      )}
    </Page>
  );
}
