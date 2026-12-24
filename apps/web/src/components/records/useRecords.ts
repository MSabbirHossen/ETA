"use client";

import { useEffect, useState } from 'react';

/** Loads once per key and keeps the last error; a changed key never shows the previous person's data */
export function useRecords<T>(key: string | undefined, load: (key: string) => Promise<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string } | null>(null);

  useEffect(() => {
    if (!key) return;
    let active = true;
    load(key)
      .then((data) => active && setState({ key, data }))
      .catch((err: Error) => active && setState({ key, error: err.message }));
    return () => {
      active = false;
    };
  }, [key, load]);

  return state && state.key === key ? { data: state.data, error: state.error } : {};
}
