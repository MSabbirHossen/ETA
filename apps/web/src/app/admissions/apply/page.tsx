"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  AdmissionStatus,
  BatchStatus,
  type IBatch,
  type ICourse,
  type IProgram,
  type ISafeAdmissionApplication,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { ProtectedRoute } from '../../../components/auth/ProtectedRoute';
import { Page } from '../../../components/layout/Page';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { useAuth } from '../../../context/AuthContext';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const control = 'mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2.5 text-base font-normal sm:text-sm';

const EMPTY = {
  programId: '',
  courseId: '',
  batchId: '',
  fullName: '',
  email: '',
  phone: '',
  dateOfBirth: '',
  city: '',
  country: '',
  highestLevel: '',
  institution: '',
  graduationYear: '',
  gradeOrGpa: '',
  guardianName: '',
  guardianPhone: '',
  guardianEmail: '',
  relationship: 'LEGAL_GUARDIAN',
};
type Form = typeof EMPTY;

/** The API fills in the linked record in lists and gives only its ID elsewhere */
const idOf = (value: unknown): string =>
  typeof value === 'string' ? value : ((value as { _id?: string } | null)?._id ?? '');
const filled = (value: string) => value.trim() || undefined;

function toPayload(form: Form) {
  return {
    programId: form.programId,
    courseId: form.courseId,
    batchId: form.batchId,
    personalInfo: {
      fullName: filled(form.fullName),
      email: filled(form.email),
      phone: filled(form.phone),
      dateOfBirth: filled(form.dateOfBirth),
      address: { city: filled(form.city), country: filled(form.country) },
    },
    education: {
      highestLevel: filled(form.highestLevel),
      institution: filled(form.institution),
      graduationYear: form.graduationYear ? Number(form.graduationYear) : undefined,
      gradeOrGpa: filled(form.gradeOrGpa),
    },
    guardianInfo:
      filled(form.guardianName) && filled(form.guardianPhone)
        ? {
            name: filled(form.guardianName),
            phone: filled(form.guardianPhone),
            email: filled(form.guardianEmail),
            relationship: form.relationship,
          }
        : undefined,
  };
}

function fromDraft(draft: ISafeAdmissionApplication): Partial<Form> {
  const { personalInfo, education, guardianInfo } = draft;
  return {
    programId: idOf(draft.programId),
    courseId: idOf(draft.courseId),
    batchId: idOf(draft.batchId),
    fullName: personalInfo?.fullName ?? '',
    email: personalInfo?.email ?? '',
    phone: personalInfo?.phone ?? '',
    dateOfBirth: personalInfo?.dateOfBirth ? String(personalInfo.dateOfBirth).slice(0, 10) : '',
    city: personalInfo?.address?.city ?? '',
    country: personalInfo?.address?.country ?? '',
    highestLevel: education?.highestLevel ?? '',
    institution: education?.institution ?? '',
    graduationYear: education?.graduationYear ? String(education.graduationYear) : '',
    gradeOrGpa: education?.gradeOrGpa ?? '',
    guardianName: guardianInfo?.name ?? '',
    guardianPhone: guardianInfo?.phone ?? '',
    guardianEmail: guardianInfo?.email ?? '',
    relationship: guardianInfo?.relationship ?? 'LEGAL_GUARDIAN',
  };
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-x-10 gap-y-4 border-b border-line py-8 first:pt-0 lg:grid-cols-[14rem_1fr]">
      <div>
        <legend className="contents">
          <span className="text-lg font-semibold">{title}</span>
        </legend>
        {hint && <p className="mt-1 text-sm text-ink-2">{hint}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function ApplicationForm() {
  const { t, formatDate } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<Form>(EMPTY);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [programs, setPrograms] = useState<IProgram[]>([]);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get<IProgram[]>('/programs?limit=100'),
      apiClient.get<ICourse[]>('/courses?limit=100'),
      apiClient.get<IBatch[]>('/batches?limit=100'),
      apiClient.get<ISafeAdmissionApplication[]>('/admissions/me'),
    ])
      .then(([programList, courseList, batchList, applications]) => {
        if (!active) return;
        const now = Date.now();
        const open = (batchList ?? []).filter(
          (batch) =>
            new Date(batch.enrollmentEnd).getTime() >= now &&
            (batch.status === BatchStatus.UPCOMING || batch.status === BatchStatus.ACTIVE),
        );
        setPrograms(programList ?? []);
        setBatches(open);
        setCourses((courseList ?? []).filter((course) => open.some((batch) => idOf(batch.courseId) === course._id)));
        const draft = (applications ?? []).find((item) => item.status === AdmissionStatus.DRAFT);
        if (draft?._id) {
          setDraftId(draft._id);
          setForm((current) => ({ ...current, ...fromDraft(draft) }));
        }
      })
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  // The account already knows the name and email, so only a different one has to be typed
  const values: Form = { ...form, fullName: form.fullName || (user?.name ?? ''), email: form.email || (user?.email ?? '') };
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const chooseCourse = (courseId: string) => {
    const options = batches.filter((batch) => idOf(batch.courseId) === courseId);
    set({
      courseId,
      batchId: options.length === 1 ? options[0]._id : '',
      programId: idOf(courses.find((course) => course._id === courseId)?.programId) || (programs.length === 1 ? programs[0]._id : ''),
    });
  };

  const save = async () => {
    const payload = toPayload(values);
    if (draftId) {
      await apiClient.patch(`/admissions/${draftId}/draft`, payload);
      return { id: draftId, payload };
    }
    const created = await apiClient.post<ISafeAdmissionApplication>('/admissions/draft', payload);
    const id = created._id ?? '';
    setDraftId(id);
    return { id, payload };
  };

  const run = async (action: () => Promise<void>) => {
    setSaving(true);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : t('common.error') });
      window.scrollTo({ top: 0 });
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = () =>
    run(async () => {
      await save();
      setNotice({ type: 'success', text: t('site.draftSaved') });
      window.scrollTo({ top: 0 });
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      if (Boolean(filled(values.guardianName)) !== Boolean(filled(values.guardianPhone))) {
        throw new Error(t('site.guardianIncomplete'));
      }
      const { id, payload } = await save();
      await apiClient.post(`/admissions/${id}/submit`, payload);
      router.push('/admissions/my-applications');
    });
  };

  const input = (name: keyof Form, text: string, options: { type?: string; required?: boolean; autoComplete?: string; min?: number; max?: number } = {}) => (
    <label className="block text-sm font-medium">
      {text}
      <input
        dir="auto"
        value={values[name]}
        onChange={(event) => set({ [name]: event.target.value })}
        {...options}
        className={control}
      />
    </label>
  );
  const choice = (name: keyof Form, text: string, options: { value: string; label: string }[], onChange?: (value: string) => void) => (
    <label className="block text-sm font-medium">
      {text}
      <select
        required
        value={values[name]}
        onChange={(event) => (onChange ? onChange(event.target.value) : set({ [name]: event.target.value }))}
        className={control}
      >
        <option value="" disabled>{t('site.choose')}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );

  if (loading) {
    return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  }

  const chosenCourse = courses.find((course) => course._id === values.courseId);

  return (
    <>
      <PageHeading title={t('site.applyForAdmission')} description={t('site.applyText')} />
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {courses.length === 0 ? (
        <EmptyState title={t('site.applyClosed')} description={t('site.applyClosedText')} />
      ) : (
        <form onSubmit={submit}>
          <Section title={t('site.chooseCourse')}>
            {choice('courseId', t('site.course'), courses.map((course) => ({ value: course._id, label: course.title })), chooseCourse)}
            {choice(
              'batchId',
              t('site.batch'),
              batches
                .filter((batch) => idOf(batch.courseId) === values.courseId)
                .map((batch) => ({ value: batch._id, label: `${batch.batchName}, ${formatDate(batch.startDate)}` })),
            )}
            {chosenCourse && !chosenCourse.programId && programs.length > 1 &&
              choice('programId', t('site.program'), programs.map((program) => ({ value: program._id, label: program.name })))}
          </Section>

          <Section title={t('site.aboutYou')}>
            {input('fullName', t('site.fullName'), { required: true, autoComplete: 'name' })}
            {input('email', t('site.emailAddress'), { required: true, type: 'email', autoComplete: 'email' })}
            {input('phone', t('site.phone'), { required: true, type: 'tel', autoComplete: 'tel' })}
            {input('dateOfBirth', t('site.birthDate'), { type: 'date', autoComplete: 'bday' })}
            {input('city', t('site.city'), { autoComplete: 'address-level2' })}
            {input('country', t('site.country'), { autoComplete: 'country-name' })}
          </Section>

          <Section title={t('site.education')}>
            {choice('highestLevel', t('site.highestLevel'), [
              { value: 'HIGH_SCHOOL', label: t('site.levelSchool') },
              { value: 'DIPLOMA', label: t('site.levelDiploma') },
              { value: 'BACHELOR', label: t('site.levelBachelor') },
              { value: 'MASTER', label: t('site.levelMaster') },
              { value: 'OTHER', label: t('site.other') },
            ])}
            {input('institution', t('site.institution'), { required: true })}
            {input('graduationYear', t('site.graduationYear'), { type: 'number', min: 1950, max: 2100 })}
            {input('gradeOrGpa', t('site.result'))}
          </Section>

          <Section title={t('site.guardianOptional')} hint={t('site.guardianHint')}>
            {input('guardianName', t('site.fullName'))}
            {input('guardianPhone', t('site.phone'), { type: 'tel' })}
            {input('guardianEmail', t('site.emailAddress'), { type: 'email' })}
            {choice('relationship', t('site.relationship'), [
              { value: 'LEGAL_GUARDIAN', label: t('site.legalGuardian') },
              { value: 'FATHER', label: t('site.father') },
              { value: 'MOTHER', label: t('site.mother') },
              { value: 'SIBLING', label: t('site.sibling') },
              { value: 'OTHER', label: t('site.other') },
            ])}
          </Section>

          <div className="flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={saveDraft}
              disabled={saving || !values.courseId || !values.batchId || !values.programId}
              className="rounded-lg border border-line-strong px-5 py-2.5 font-semibold hover:bg-raised disabled:opacity-50"
            >
              {t('site.saveDraft')}
            </button>
            <button type="submit" disabled={saving} className="btn-brand-primary rounded-lg px-5 py-2.5 disabled:opacity-50">
              {t('site.sendApplication')}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

export default function AdmissionApplyPage() {
  return (
    <ProtectedRoute>
      <Page>
        <ApplicationForm />
      </Page>
    </ProtectedRoute>
  );
}
