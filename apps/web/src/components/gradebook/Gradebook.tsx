"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import {
  GradePublicationStatus,
  GradeSourceType,
  type IBatch,
  type ICourse,
  type IGradebookOverviewResponse,
  type IGradeCategoryConfig,
  type IStudentGradeResult,
} from '@eta/types';
import { apiClient } from '../../lib/api-client';
import { label } from '../../lib/labels';
import { ETALoader } from '../brand/ETALoader';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { Notice, type NoticeMessage } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { Status } from '../ui/Status';

const RELEASED: GradePublicationStatus[] = [
  GradePublicationStatus.PUBLISHED,
  GradePublicationStatus.CORRECTED,
];
const SOURCES = [
  GradeSourceType.ASSIGNMENT,
  GradeSourceType.QUIZ,
  GradeSourceType.EXAM,
  GradeSourceType.ATTENDANCE,
];

const field = 'w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm text-ink';
const secondaryButton =
  'rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:bg-raised disabled:opacity-50';
const primaryButton = 'btn-brand-primary rounded-lg px-3.5 py-2 text-sm disabled:opacity-50';

const messageOf = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

interface GradebookProps {
  title: string;
  description: string;
  /** Administrators approve and publish; teachers send results to them. */
  canPublish: boolean;
}

export function Gradebook({ title, description, canPublish }: GradebookProps) {
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [batchId, setBatchId] = useState('');
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [data, setData] = useState<IGradebookOverviewResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<IStudentGradeResult | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get<ICourse[]>('/courses?mine=true'),
      apiClient.get<IBatch[]>('/batches?mine=true'),
    ])
      .then(([courseList, batchList]) => {
        if (!active) return;
        setCourses(courseList ?? []);
        setBatches(batchList ?? []);
        setBatchId(batchList?.[0]?._id ?? '');
      })
      .catch((err) => active && setLoadError(messageOf(err, 'Your batches could not be loaded.')))
      .finally(() => active && setLoadingBatches(false));
    return () => {
      active = false;
    };
  }, []);

  const batch = batches.find((item) => item._id === batchId);
  const path = batch ? `/gradebooks/${batch.courseId}/${batch._id}` : null;

  const load = useCallback(async () => {
    if (!path) return;
    try {
      const next = await apiClient.get<IGradebookOverviewResponse>(path);
      setLoadError(null);
      setData(next);
    } catch (err) {
      setData(null);
      setLoadError(messageOf(err, 'The gradebook could not be loaded.'));
    }
  }, [path]);

  useEffect(() => {
    if (!path) return;
    let active = true;
    apiClient
      .get<IGradebookOverviewResponse>(path)
      .then((next) => {
        if (!active) return;
        setLoadError(null);
        setData(next);
      })
      .catch((err) => {
        if (!active) return;
        setData(null);
        setLoadError(messageOf(err, 'The gradebook could not be loaded.'));
      });
    return () => {
      active = false;
    };
  }, [path]);

  const run = async (action: string, body: object, success: string) => {
    if (!path) return;
    setPending(action);
    setNotice(null);
    try {
      await apiClient.post(`${path}/${action}`, body);
      await load();
      setNotice({ type: 'success', text: success });
    } catch (err) {
      setNotice({ type: 'error', text: messageOf(err, 'That did not work. Try again.') });
    } finally {
      setPending(null);
    }
  };

  const batchGroups = useMemo(
    () =>
      courses
        .map((course) => ({ course, items: batches.filter((item) => item.courseId === course._id) }))
        .filter((group) => group.items.length > 0),
    [courses, batches],
  );

  const chooseBatch = (id: string) => {
    setBatchId(id);
    setData(null);
    setNotice(null);
    setExpandedId(null);
  };

  const counts = data?.statusCounts;
  const drafts = counts?.[GradePublicationStatus.DRAFT] ?? 0;
  const waiting = counts?.[GradePublicationStatus.TEACHER_REVIEWED] ?? 0;
  const approved = counts?.[GradePublicationStatus.ADMIN_APPROVED] ?? 0;
  const released =
    (counts?.[GradePublicationStatus.PUBLISHED] ?? 0) +
    (counts?.[GradePublicationStatus.CORRECTED] ?? 0);

  return (
    <div className="space-y-6">
      <PageHeading title={title} description={description}>
        <label className="w-full text-xs font-medium text-ink-2 sm:w-auto">
          Batch
          <select
            value={batchId}
            onChange={(event) => chooseBatch(event.target.value)}
            disabled={batches.length === 0}
            className={`${field} mt-1 sm:min-w-72`}
          >
            {batches.length === 0 && <option value="">No batches</option>}
            {batchGroups.map(({ course, items }) => (
              <optgroup key={course._id} label={course.title}>
                {items.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.batchName} ({item.batchCode})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" className={secondaryButton} disabled={!data} onClick={() => setShowSettings(true)}>
          Weights and pass mark
        </button>
      </PageHeading>

      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      {loadError && (
        <Notice type="error" onRetry={path ? load : undefined}>
          {loadError}
        </Notice>
      )}

      {loadingBatches || (path && !data && !loadError) ? (
        <div className="flex justify-center py-20">
          <ETALoader size="md" label="Loading grades" />
        </div>
      ) : !path && !loadError ? (
        <EmptyState
          title="No batches yet"
          description="Grades appear here once a course has a batch that is assigned to you."
        />
      ) : data ? (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              {[
                ['Students', data.totalStudents],
                ['Class average', data.totalStudents ? `${data.averagePercentage}%` : 'None yet'],
                ['Passing', `${data.passingCount} of ${data.totalStudents}`],
                ['Released', `${released} of ${data.totalStudents}`],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-xs text-ink-2">{name}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButton}
                disabled={pending !== null}
                onClick={() => run('calculate', {}, 'Grades are up to date with the latest marks.')}
              >
                {pending === 'calculate' ? 'Recalculating' : 'Recalculate'}
              </button>
              {drafts > 0 && !canPublish && (
                <button
                  type="button"
                  className={primaryButton}
                  disabled={pending !== null}
                  onClick={() => run('submit-review', {}, 'Sent to the office for approval.')}
                >
                  Send for approval ({drafts})
                </button>
              )}
              {canPublish && drafts + waiting > 0 && (
                <button
                  type="button"
                  className={approved > 0 ? secondaryButton : primaryButton}
                  disabled={pending !== null}
                  onClick={() => run('approve', {}, 'Results approved. Publish them when you are ready.')}
                >
                  Approve ({drafts + waiting})
                </button>
              )}
              {canPublish && approved > 0 && (
                <button
                  type="button"
                  className={primaryButton}
                  disabled={pending !== null}
                  onClick={() =>
                    run('publish', {}, 'Results published. Students and guardians can see them now.')
                  }
                >
                  Publish ({approved})
                </button>
              )}
            </div>
          </div>

          {data.results.length === 0 ? (
            <EmptyState
              title="No grades yet"
              description="Recalculate after marking the first assignment or quiz, and each enrolled student will be listed here."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full min-w-3xl text-start text-sm">
                <thead className="border-b border-line text-xs text-ink-2">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-start font-medium">Student</th>
                    {data.config.categories.map((category) => (
                      <th scope="col" key={category.id} className="px-3 py-3 text-end font-medium">
                        {category.name}
                        <span className="block font-normal text-ink-3">out of {category.weight}</span>
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-3 text-end font-medium">Total</th>
                    <th scope="col" className="px-3 py-3 text-start font-medium">Grade</th>
                    <th scope="col" className="px-3 py-3 text-start font-medium">Status</th>
                    <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.results.map((result) => {
                    const expanded = expandedId === result.studentId;
                    const isReleased = RELEASED.includes(result.publicationStatus);
                    return (
                      <React.Fragment key={result.studentId}>
                        <tr>
                          <th scope="row" className="px-4 py-3 text-start font-normal">
                            <span className="block font-semibold text-ink">{result.studentName}</span>
                            <span className="block text-xs text-ink-3">{result.studentEmail}</span>
                          </th>
                          {data.config.categories.map((category) => {
                            const part = result.categoryContributions.find(
                              (item) => item.categoryId === category.id,
                            );
                            return (
                              <td key={category.id} className="px-3 py-3 text-end tabular-nums">
                                {part ? part.weightedContribution : <span className="text-ink-3">None</span>}
                              </td>
                            );
                          })}
                          <td className="px-3 py-3 text-end font-semibold tabular-nums">
                            {result.finalPercentage}%
                            {result.override?.isOverridden && (
                              <span className="block text-xs font-normal text-warn">
                                was {result.calculatedPercentage}%
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-semibold">{result.letterGrade}</span>{' '}
                            <span className={result.isPassed ? 'text-ok' : 'text-bad'}>
                              {result.isPassed ? 'Pass' : 'Fail'}
                            </span>
                          </td>
                          <td className="px-3 py-3"><Status value={result.publicationStatus} /></td>
                          <td className="whitespace-nowrap px-4 py-3 text-end">
                            <button
                              type="button"
                              onClick={() => setEditing(result)}
                              className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised"
                            >
                              {isReleased ? 'Correct' : 'Change'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : result.studentId)}
                              aria-expanded={expanded}
                              aria-label={`${expanded ? 'Hide' : 'Show'} marks for ${result.studentName}`}
                              className="ms-1 rounded-lg p-1.5 align-middle text-ink-2 hover:bg-raised"
                            >
                              {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                            </button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="bg-canvas">
                            <td colSpan={5 + data.config.categories.length} className="px-4 py-4">
                              <MarksBreakdown result={result} />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {editing && path && (
        <GradeDialog
          result={editing}
          path={path}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            await load();
            setNotice({ type: 'success', text });
          }}
        />
      )}
      {showSettings && data && path && (
        <SettingsDialog
          data={data}
          path={path}
          onClose={() => setShowSettings(false)}
          onSaved={async () => {
            setShowSettings(false);
            await run('calculate', {}, 'Settings saved and grades recalculated.');
          }}
        />
      )}
    </div>
  );
}

function MarksBreakdown({ result }: { result: IStudentGradeResult }) {
  const corrections = result.correctionHistory ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {result.categoryContributions.map((part) => (
          <div key={part.categoryId}>
            <h3 className="font-semibold">{part.categoryName}</h3>
            {part.itemScores?.length ? (
              <ul className="mt-1 divide-y divide-line">
                {part.itemScores.map((item) => (
                  <li key={item.sourceId} className="flex justify-between gap-4 py-1.5">
                    <span className="min-w-0">
                      {item.sourceTitle}
                      {item.isDropped && <span className="text-ink-3"> (not counted)</span>}
                      {item.isLate && <span className="text-warn"> (late)</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {item.obtainedMarks} of {item.maxMarks}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-ink-3">No marks yet</p>
            )}
          </div>
        ))}
      </div>
      {result.override?.isOverridden && (
        <p className="text-ink-2">
          Changed by hand to {result.override.overrideContribution}%. Reason: {result.override.reason}
        </p>
      )}
      {corrections.map((correction, index) => (
        <p key={index} className="text-ink-2">
          Corrected after release. Reason: {correction.reason}
        </p>
      ))}
    </div>
  );
}

interface GradeDialogProps {
  result: IStudentGradeResult;
  path: string;
  onClose: () => void;
  onSaved: (text: string) => void;
}

function GradeDialog({ result, path, onClose, onSaved }: GradeDialogProps) {
  const isReleased = RELEASED.includes(result.publicationStatus);
  const [score, setScore] = useState(String(result.finalPercentage));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const base = `${path}/students/${result.studentId}`;
      if (isReleased) {
        await apiClient.post(`${base}/correct`, { newContribution: Number(score), reason });
      } else {
        await apiClient.post(`${base}/override`, { overrideContribution: Number(score), reason });
      }
      onSaved(`${result.studentName}'s grade is now ${Number(score)}%.`);
    } catch (err) {
      setError(messageOf(err, 'The grade could not be saved.'));
      setSaving(false);
    }
  };

  return (
    <Dialog title={isReleased ? 'Correct a released grade' : 'Change a grade'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        <p className="text-ink-2">
          {result.studentName} has {result.finalPercentage}%, calculated as {result.calculatedPercentage}% from
          marked work.
          {isReleased && ' The student and guardian will see the new grade straight away.'}
        </p>
        <label className="block font-medium">
          New total (%)
          <input
            type="number"
            step="0.01"
            min="0"
            max="100"
            required
            value={score}
            onChange={(event) => setScore(event.target.value)}
            className={`${field} mt-1 font-normal`}
          />
        </label>
        <label className="block font-medium">
          Reason
          <textarea
            rows={3}
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={`${field} mt-1 font-normal`}
          />
          <span className="mt-1 block text-xs font-normal text-ink-3">Kept in the activity record.</span>
        </label>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>Cancel</button>
          <button type="submit" className={primaryButton} disabled={saving}>
            {saving ? 'Saving' : 'Save grade'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface SettingsDialogProps {
  data: IGradebookOverviewResponse;
  path: string;
  onClose: () => void;
  onSaved: () => void;
}

function SettingsDialog({ data, path, onClose, onSaved }: SettingsDialogProps) {
  const [categories, setCategories] = useState<IGradeCategoryConfig[]>(data.config.categories);
  const [passMark, setPassMark] = useState(String(data.config.passingPercentage ?? 60));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = categories.reduce((sum, category) => sum + Number(category.weight), 0);

  const change = (index: number, patch: Partial<IGradeCategoryConfig>) =>
    setCategories((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (Math.abs(total - 100) > 0.01) {
      setError(`The weights add up to ${total}%. They must add up to 100%.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiClient.put(`${path}/config`, {
        categories,
        passingPercentage: Number(passMark),
        gradeScale: data.config.gradeScale,
        attendanceFullScorePercentage: data.config.attendanceFullScorePercentage,
      });
      onSaved();
    } catch (err) {
      setError(messageOf(err, 'The settings could not be saved.'));
      setSaving(false);
    }
  };

  return (
    <Dialog title="Weights and pass mark" onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5 text-sm">
        <fieldset className="space-y-3">
          <legend className="mb-2 font-medium">What counts towards the total</legend>
          {categories.map((category, index) => (
            <div
              key={category.id}
              className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-2 sm:grid-cols-[1fr_9rem_5.5rem_auto]"
            >
              <input
                aria-label="Name"
                required
                value={category.name}
                onChange={(event) => change(index, { name: event.target.value })}
                className={`${field} col-span-3 sm:col-span-1`}
              />
              <select
                aria-label={`Marks used for ${category.name}`}
                value={category.sourceType}
                onChange={(event) => change(index, { sourceType: event.target.value as GradeSourceType })}
                className={field}
              >
                {[...new Set([...SOURCES, category.sourceType])].map((source) => (
                  <option key={source} value={source}>{label(source)}</option>
                ))}
              </select>
              <div className="relative">
                <input
                  aria-label={`Weight of ${category.name} in percent`}
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={category.weight}
                  onChange={(event) => change(index, { weight: Number(event.target.value) })}
                  className={`${field} pe-7 text-end tabular-nums`}
                />
                <span className="pointer-events-none absolute inset-y-0 end-2.5 flex items-center text-ink-3">%</span>
              </div>
              <button
                type="button"
                aria-label={`Remove ${category.name}`}
                disabled={categories.length === 1}
                onClick={() => setCategories((current) => current.filter((_, i) => i !== index))}
                className="rounded-lg p-2 text-ink-2 hover:bg-bad-soft hover:text-bad disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setCategories((current) => [
                  ...current,
                  {
                    id: `category-${Date.now()}`,
                    name: 'New item',
                    weight: Math.max(0, 100 - total),
                    sourceType: GradeSourceType.ASSIGNMENT,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 font-semibold text-accent hover:bg-raised"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add item
            </button>
            <span className={`tabular-nums ${total === 100 ? 'text-ok' : 'text-bad'}`}>Total {total}%</span>
          </div>
        </fieldset>
        <label className="block font-medium">
          Pass mark (%)
          <input
            type="number"
            min="0"
            max="100"
            required
            value={passMark}
            onChange={(event) => setPassMark(event.target.value)}
            className={`${field} mt-1 font-normal`}
          />
        </label>
        {error && <Notice type="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>Cancel</button>
          <button type="submit" className={primaryButton} disabled={saving}>
            {saving ? 'Saving' : 'Save and recalculate'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
