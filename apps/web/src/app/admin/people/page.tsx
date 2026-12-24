"use client";

import { useEffect, useState } from 'react';
import { UserRole, UserStatus, type IUser } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import { RecordForm, text, type FormField } from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { useAuth } from '../../../context/AuthContext';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';

const ROLES = Object.values(UserRole);

export default function AdminPeoplePage() {
  const { activeRole } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [reload, setReload] = useState(0);
  const [people, setPeople] = useState<IUser[] | null>(null);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [editing, setEditing] = useState<IUser | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: '100' });
      if (search.trim()) params.set('search', search.trim());
      if (role) params.set('role', role);
      apiClient
        .get<IUser[]>(`/users?${params}`)
        .then((list) => active && setPeople(list ?? []))
        .catch((err: Error) => {
          if (!active) return;
          setPeople([]);
          setNotice({ type: 'error', text: err.message });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, role, reload]);

  // Only a super admin may give out or remove super admin access
  const assignable = ROLES.filter(
    (item) => item !== UserRole.SUPER_ADMIN || activeRole === UserRole.SUPER_ADMIN,
  );
  const fields: FormField[] = [
    ...assignable.map((item): FormField => ({ name: item, label: label(item), type: 'checkbox', half: true })),
    {
      name: 'status',
      label: 'Account',
      type: 'select',
      required: true,
      options: Object.values(UserStatus).map((value) => ({ value, label: label(value) })),
      hint: 'A suspended person cannot sign in to any part of the academy.',
    },
  ];

  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <PageHeading
        title="People"
        description="Everyone with an account. New accounts start as visitors until an application is accepted or a role is given here."
      />
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search people"
          placeholder="Search by name or email"
          className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value)}
          aria-label="Role"
          className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
        >
          <option value="">All roles</option>
          {ROLES.map((item) => (
            <option key={item} value={item}>{label(item)}</option>
          ))}
        </select>
      </div>

      {!people ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading people" /></div>
      ) : people.length === 0 ? (
        <EmptyState title="Nobody found" description="Try another name, email address or role." />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {people.map((person) => (
            <li key={person._id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-6">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{person.name}</p>
                <p className="truncate text-sm text-ink-2">{person.email}</p>
              </div>
              <p className="text-sm text-ink-2 sm:w-52">{person.roles.map(label).join(', ')}</p>
              <div className="flex items-center justify-between gap-4 sm:w-52 sm:justify-end">
                <Status value={person.status} />
                <button
                  type="button"
                  onClick={() => setEditing(person)}
                  className="rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised"
                >
                  Change access
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <RecordForm
          title={`Access for ${editing.name}`}
          intro="A person with several roles chooses between them in the account menu."
          fields={fields}
          initial={{
            ...Object.fromEntries(ROLES.map((item) => [item, editing.roles.includes(item)])),
            status: editing.status,
          }}
          submitLabel="Save access"
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const roles = ROLES.filter((item) => values[item] === true);
            if (roles.length === 0) throw new Error('Choose at least one role.');
            await apiClient.patch(`/users/${editing._id}/roles`, { roles, status: text(values.status) });
            setNotice({ type: 'success', text: `${editing.name}'s access is saved.` });
            setEditing(null);
            setReload((count) => count + 1);
          }}
        />
      )}
    </Page>
  );
}
