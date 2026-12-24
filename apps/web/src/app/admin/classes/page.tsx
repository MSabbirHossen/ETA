"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Teaching } from '../../../components/teaching/Teaching';

export default function AdminClassesPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <Teaching
        title="Classes and lessons"
        description="Schedule live classes, write lessons and attach materials for every course."
        office
      />
    </Page>
  );
}
