"use client";

import { useEffect, useState } from 'react';
import { AuditCategory, AuditResult, UserRole, type IAuditLog, type IAuditLogListResponse } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { Dialog } from '../../../components/ui/Dialog';
import { DownloadButton } from '../../../components/ui/DownloadButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { Status } from '../../../components/ui/Status';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

const secondary = 'rounded-lg border border-line-strong px-3.5 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50';
const who = (log: IAuditLog) => log.actor.name || log.actor.email || (log.actor.type === 'SYSTEM' ? 'The system' : 'Unknown person');
const show = (value: unknown) => (value === null || value === undefined || value === '' ? 'empty' : typeof value === 'object' ? JSON.stringify(value) : String(value));

function Details({ log, onClose }: { log: IAuditLog; onClose: () => void }) {
  const { formatDateTime } = useI18n();
  const keys = [...new Set([...Object.keys(log.previousValue ?? {}), ...Object.keys(log.newValue ?? {})])];
  const changes = log.changes?.length
    ? log.changes
    : keys.map((key) => ({ field: key, before: log.previousValue?.[key], after: log.newValue?.[key] }));
  const facts = [
    ['Who', who(log)],
    ['When', formatDateTime(log.occurredAt)],
    ['Reason', log.reason],
    ['Record', [log.resourceType, log.resourceId].filter(Boolean).join(' ')],
    ['IP address', log.ipAddress],
    ['Request', log.requestId],
  ].filter(([, value]) => value);
  return (
    <Dialog title={label(log.action)} onClose={onClose} wide>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {facts.map(([name, value]) => (
          <div key={name}><dt className="text-sm text-ink-3">{name}</dt><dd dir="auto" className="wrap-anywhere">{value}</dd></div>
        ))}
      </dl>
      {changes.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{['Field', 'Before', 'After'].map((name) => <th key={name} scope="col" className="border-b border-line-strong py-2 pe-4 text-start font-semibold">{name}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {changes.map((change) => (
                <tr key={change.field}>
                  <th scope="row" className="py-2 pe-4 text-start font-medium">{label(change.field.replace(/([a-z])([A-Z])/g, '$1_$2'))}</th>
                  <td className="py-2 pe-4 text-ink-2 wrap-anywhere">{show(change.before)}</td>
                  <td className="py-2 wrap-anywhere">{show(change.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}

function AuditLog() {
  const { formatDateTime } = useI18n();
  const [filters, setFilters] = useState({ category: '', result: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<IAuditLogListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<IAuditLog | null>(null);
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();

  useEffect(() => {
    let active = true;
    apiClient
      .get<IAuditLogListResponse>(`/audit-logs?${query}&page=${page}&limit=25`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [query, page]);

  const set = (change: Partial<typeof filters>) => {
    setFilters((current) => ({ ...current, ...change }));
    setPage(1);
  };
  const field = 'mt-1 block rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal max-sm:w-full';

  return (
    <>
      <PageHeading title="Activity log" description="Who changed what, and when. Nobody can edit or delete these entries.">
        <DownloadButton key={query} endpoint={`/audit-logs/export?${query}`} filename="eta-activity-log.csv" className={`${secondary} inline-flex items-center gap-2`}>CSV for Excel</DownloadButton>
      </PageHeading>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium max-sm:w-full">
          Area
          <select value={filters.category} onChange={(event) => set({ category: event.target.value })} className={field}>
            <option value="">All</option>
            {Object.values(AuditCategory).map((value) => <option key={value} value={value}>{value === AuditCategory.AI ? 'AI' : label(value)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium max-sm:w-full">
          Outcome
          <select value={filters.result} onChange={(event) => set({ result: event.target.value })} className={field}>
            <option value="">All</option>
            <option value={AuditResult.SUCCESS}>Worked</option>
            <option value={AuditResult.FAILURE}>Failed or refused</option>
          </select>
        </label>
        <label className="text-sm font-medium max-sm:w-full">From<input type="date" max={filters.to || undefined} value={filters.from} onChange={(event) => set({ from: event.target.value })} className={field} /></label>
        <label className="text-sm font-medium max-sm:w-full">To<input type="date" min={filters.from || undefined} value={filters.to} onChange={(event) => set({ to: event.target.value })} className={field} /></label>
      </div>
      {error && <Notice type="error">{error}</Notice>}
      {!data ? (
        !error && <div className="flex justify-center py-20"><ETALoader size="md" label="Loading" /></div>
      ) : data.items.length === 0 ? (
        <EmptyState title="Nothing recorded for this choice" />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.items.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{label(log.action)}</span>
                    {log.result === AuditResult.FAILURE && <Status value="failed" />}
                  </p>
                  <p className="text-sm text-ink-2"><bdi>{who(log)}</bdi>, {formatDateTime(log.occurredAt)}</p>
                </div>
                <button type="button" onClick={() => setSelected(log)} aria-label={`Details of ${label(log.action)}`} className="shrink-0 rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised">Details</button>
              </li>
            ))}
          </ul>
          {data.totalPages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between gap-4 text-sm">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={secondary}>Newer</button>
              <span>Page {page} of {data.totalPages}</span>
              <button type="button" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className={secondary}>Older</button>
            </nav>
          )}
        </>
      )}
      {selected && <Details log={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

export default function AdminAuditPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <AuditLog />
    </Page>
  );
}
