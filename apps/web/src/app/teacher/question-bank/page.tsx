"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { QuestionBank } from '../../../components/teaching/QuestionBank';
import { useAuth } from '../../../context/AuthContext';

export default function QuestionBankPage() {
  const { activeRole } = useAuth();
  return (
    <Page roles={[UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <QuestionBank office={activeRole !== UserRole.TEACHER} />
    </Page>
  );
}
