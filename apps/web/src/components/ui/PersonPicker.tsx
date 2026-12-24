"use client";

import { useEffect, useId, useState } from 'react';
import type { IUser, UserRole } from '@eta/types';
import { apiClient } from '../../lib/api-client';

export interface Person {
  _id: string;
  name: string;
  email?: string;
}

interface PersonPickerProps {
  value: Person[];
  onChange: (people: Person[]) => void;
  role?: UserRole;
  multiple?: boolean;
  id?: string;
}

/** Finds people by name or email, for office staff who may see the user list. */
export function PersonPicker({ value, onChange, role, multiple = false, id }: PersonPickerProps) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; people: Person[]; failed?: boolean } | null>(null);
  const listId = useId();
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ search: term, limit: '8' });
      if (role) params.set('role', role);
      apiClient
        .get<IUser[]>(`/users?${params}`)
        .then((people) => active && setFound({ query: term, people: people ?? [] }))
        .catch(() => active && setFound({ query: term, people: [], failed: true }));
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, role]);

  const choose = (person: Person) => {
    const picked = { _id: person._id, name: person.name, email: person.email };
    onChange(multiple ? [...value.filter((item) => item._id !== person._id), picked] : [picked]);
    setQuery('');
    setFound(null);
  };

  const results = term.length >= 2 && found?.query === term ? found : null;

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((person) => (
            <li key={person._id} className="flex items-center gap-2 rounded-lg bg-brand-soft py-1 ps-3 pe-1 text-sm">
              <span className="min-w-0 truncate">
                {person.name}
                {person.email && <span className="text-ink-3"> {person.email}</span>}
              </span>
              <button
                type="button"
                onClick={() => onChange(value.filter((item) => item._id !== person._id))}
                className="rounded-md px-2 py-0.5 font-semibold text-accent hover:bg-surface"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {(multiple || value.length === 0) && (
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Type a name or email"
          aria-controls={listId}
          className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm font-normal text-ink"
        />
      )}
      <div id={listId} aria-live="polite">
        {results && (
          <ul className="mt-1 divide-y divide-line rounded-lg border border-line bg-surface">
            {results.people.map((person) => (
              <li key={person._id}>
                <button
                  type="button"
                  onClick={() => choose(person)}
                  className="w-full px-3 py-2 text-start text-sm hover:bg-raised"
                >
                  <span className="font-medium">{person.name}</span>
                  <span className="block text-xs text-ink-3">{person.email}</span>
                </button>
              </li>
            ))}
            {results.people.length === 0 && (
              <li className="px-3 py-2 text-sm text-ink-2">
                {results.failed ? 'People could not be loaded. Try again.' : `Nobody matches "${term}".`}
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
