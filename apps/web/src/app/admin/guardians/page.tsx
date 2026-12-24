"use client";

import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { ConfirmDialog, type Confirmation } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { RecordForm, people, text } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { useAuth } from '../../../context/AuthContext';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

interface LinkedPerson {
  _id?: string;
  name?: string;
  email?: string;
}

interface GuardianLink {
  _id: string;
  guardianId: LinkedPerson | null;
  studentId: LinkedPerson | null;
  relationship: string;
  status: 'ACTIVE' | 'PENDING' | 'REVOKED';
  verified: boolean;
  isPrimary?: boolean;
}

const RELATIONSHIPS = ['FATHER', 'MOTHER', 'PARENT', 'SIBLING', 'LEGAL_GUARDIAN', 'OTHER'];

export default function AdminGuardiansPage() {
  const { activeRole } = useAuth();
  const [links, setLinks] = useState<GuardianLink[] | null>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  // Only administrators may look up the student list
  const canAdd = activeRole !== UserRole.STAFF;

  const load = useCallback(
    () => apiClient.get<GuardianLink[]>('/guardians/links').then((list) => setLinks(list ?? [])),
    [],
  );

  useEffect(() => {
    let active = true;
    load().catch((err: Error) => {
      if (!active) return;
      setLinks([]);
      setNotice({ type: 'error', text: err.message });
    });
    return () => {
      active = false;
    };
  }, [load]);

  const act = async (request: Promise<unknown>, message: string) => {
    await request;
    await load();
    setNotice({ type: 'success', text: message });
  };

  const names = (link: GuardianLink) => ({
    guardian: link.guardianId?.name ?? 'Deleted account',
    student: link.studentId?.name ?? 'Deleted account',
  });

  const askVerify = (link: GuardianLink) => {
    const { guardian, student } = names(link);
    setConfirmation({
      title: 'Verify this guardian',
      body: `${guardian} will see ${student}'s attendance, released grades and invoices. Check their identity first.`,
      confirmLabel: 'Verify guardian',
      onConfirm: () =>
        act(apiClient.post(`/guardians/links/${link._id}/verify`, { verified: true }), `${guardian} is verified.`),
    });
  };

  const askRevoke = (link: GuardianLink) => {
    const { guardian, student } = names(link);
    setConfirmation({
      title: 'Remove this link',
      body: `${guardian} will no longer see anything about ${student}.`,
      confirmLabel: 'Remove link',
      destructive: true,
      onConfirm: () => act(apiClient.post(`/guardians/links/${link._id}/revoke`), 'The link is removed.'),
    });
  };

  return (
    <Page roles={[UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <PageHeading
        title="Guardians"
        description="A guardian sees a student's records only after the link between them is verified here."
      >
        {canAdd && (
          <button type="button" onClick={() => setAdding(true)} className="btn-brand-primary rounded-lg px-4 py-2 text-sm">
            Link a guardian
          </button>
        )}
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}

      {!links ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading guardians" /></div>
      ) : links.length === 0 ? (
        <EmptyState title="No guardians linked yet" description="Students can also send a request from their profile page." />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {links.map((link) => {
            const { guardian, student } = names(link);
            const revoked = link.status === 'REVOKED';
            return (
              <li key={link._id} className="flex flex-col gap-2 px-4 py-3.5 md:flex-row md:items-center md:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{guardian}</p>
                  <p className="truncate text-sm text-ink-2">{link.guardianId?.email}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    {label(link.relationship)} of <span className="font-semibold">{student}</span>
                  </p>
                  {link.isPrimary && <p className="text-sm text-ink-2">Main contact</p>}
                </div>
                <div className="flex items-center gap-1 md:w-64 md:justify-end">
                  <span className="me-auto md:me-2">
                    <Status
                      value={revoked ? 'revoked' : link.verified ? 'verified' : 'pending'}
                      text={revoked ? 'Removed' : link.verified ? 'Verified' : 'Waiting for check'}
                    />
                  </span>
                  {!revoked && !link.verified && (
                    <button type="button" onClick={() => askVerify(link)} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised">
                      Verify
                    </button>
                  )}
                  {!revoked && (
                    <button type="button" onClick={() => askRevoke(link)} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-bad hover:bg-bad-soft">
                      Remove
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <RecordForm
          title="Link a guardian"
          intro="Both people need an account first."
          submitLabel="Create link"
          fields={[
            { name: 'student', label: 'Student', type: 'person', role: UserRole.STUDENT, required: true },
            { name: 'guardianEmail', label: "Guardian's email", type: 'email', required: true },
            { name: 'relationship', label: 'Relationship', type: 'select', required: true, options: RELATIONSHIPS.map((value) => ({ value, label: label(value) })) },
            { name: 'isPrimary', label: 'Main contact', type: 'checkbox', half: true },
            { name: 'emergencyContact', label: 'Emergency contact', type: 'checkbox', half: true },
          ]}
          initial={{ student: [], guardianEmail: '', relationship: 'PARENT', isPrimary: false, emergencyContact: false }}
          onClose={() => setAdding(false)}
          onSubmit={async (values) => {
            await apiClient.post('/guardians/links', {
              guardianEmail: text(values.guardianEmail),
              studentId: people(values.student)[0],
              relationship: values.relationship,
              isPrimary: values.isPrimary,
              emergencyContact: values.emergencyContact,
            });
            setAdding(false);
            await load();
            setNotice({ type: 'success', text: 'Link created. Verify it to give the guardian access.' });
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    </Page>
  );
}
