"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Assignments } from '../../../components/teaching/Assignments';

export default function TeacherAssignmentsPage() {
  return (
    <Page roles={[UserRole.TEACHER]}>
      <Assignments />
    </Page>
  );
}
