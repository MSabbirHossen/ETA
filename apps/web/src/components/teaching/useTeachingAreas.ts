"use client";

import { useEffect, useState } from 'react';
import type { IBatch, ICourse } from '@eta/types';
import { apiClient } from '../../lib/api-client';

/** The courses and batches the signed-in teacher or office may work with */
export function useTeachingAreas(office: boolean) {
  const [areas, setAreas] = useState<{ courses: ICourse[]; batches: IBatch[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const own = office ? '?limit=100' : '?limit=100&mine=true';
    Promise.all([apiClient.get<ICourse[]>(`/courses${own}`), apiClient.get<IBatch[]>(`/batches${own}`)])
      .then(([courses, batches]) => active && setAreas({ courses: courses ?? [], batches: batches ?? [] }))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [office]);

  const courses = areas?.courses ?? [];
  const batches = areas?.batches ?? [];
  return {
    ready: areas !== null,
    error,
    courses,
    batches,
    areaName: (courseId: string, batchId: string) =>
      [courses.find((item) => item._id === courseId)?.title, batches.find((item) => item._id === batchId)?.batchName]
        .filter(Boolean)
        .join(', '),
    courseOptions: courses.map((item) => ({ value: item._id, label: item.title })),
    batchOptions: (courseId: unknown) =>
      batches.filter((item) => item.courseId === courseId).map((item) => ({ value: item._id, label: item.batchName })),
  };
}
