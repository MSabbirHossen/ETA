"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Assignments } from '../../../components/teaching/Assignments';

export default function AdminAssignmentsPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <Assignments office />
    </Page>
  );
}
