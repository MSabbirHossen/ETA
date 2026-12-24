"use client";

import type { IStudentGradeResult } from '@eta/types';
import { GradeRecords } from '../../../components/records/GradeRecords';
import { RecordPage } from '../../../components/records/RecordPage';
import { apiClient } from '../../../lib/api-client';

const load = () => apiClient.get<IStudentGradeResult[]>('/grades/me').then((grades) => grades ?? []);

export default function StudentGradesPage() {
  return (
    <RecordPage title="grades" description="gradesText" load={load}>
      {(grades) => <GradeRecords grades={grades} />}
    </RecordPage>
  );
}
