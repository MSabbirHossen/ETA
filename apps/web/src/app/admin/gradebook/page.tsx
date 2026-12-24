"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Gradebook } from '../../../components/gradebook/Gradebook';

export default function AdminGradebookPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <Gradebook
        title="Results"
        description="Check each batch, approve its results, then publish them to students and guardians."
        canPublish={true}
      />
    </Page>
  );
}
