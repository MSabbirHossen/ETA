"use client";

import { useEffect, useState } from 'react';
import type { IBatch, ICourse, IEnrollment } from '@eta/types';
import { apiClient } from '../../lib/api-client';

export interface MyCourse {
  enrollment: IEnrollment;
  course?: ICourse;
  batch?: IBatch;
}

export function useMyCourses() {
  const [items, setItems] = useState<MyCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get<IEnrollment[]>('/enrollments/my-enrollments'),
      apiClient.get<ICourse[]>('/courses?mine=true'),
      apiClient.get<IBatch[]>('/batches?mine=true'),
    ])
      .then(([enrollments, courses, batches]) => {
        if (!active) return;
        setItems(
          (enrollments ?? []).map((enrollment) => ({
            enrollment,
            course: courses?.find((course) => course._id === enrollment.courseId),
            batch: batches?.find((batch) => batch._id === enrollment.batchId),
          })),
        );
      })
      .catch((err: Error) => {
        if (!active) return;
        setItems([]);
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  return { items, error };
}
