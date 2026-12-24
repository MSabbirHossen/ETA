"use client";

import { UserRole, type IInvoice, type IPayment } from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Children, type Child } from '../../../components/guardian/Children';
import { Page } from '../../../components/layout/Page';
import { FeeRecords } from '../../../components/records/FeeRecords';
import { useRecords } from '../../../components/records/useRecords';
import { Notice } from '../../../components/ui/Notice';
import { useI18n } from '../../../i18n';
import { apiClient } from '../../../lib/api-client';

const load = (studentId: string) =>
  Promise.all([
    apiClient.get<IInvoice[]>(`/finance/invoices/student/${studentId}?limit=100`),
    apiClient.get<IPayment[]>(`/finance/payments/student/${studentId}?limit=100`),
  ]).then(([invoices, payments]) => ({ invoices: invoices ?? [], payments: payments ?? [] }));

function ChildFees({ child }: { child: Child }) {
  const { t } = useI18n();
  const { data, error } = useRecords(child.student._id, load);
  if (error) return <Notice type="error">{error}</Notice>;
  if (!data) return <div className="flex justify-center py-20"><ETALoader size="md" label={t('common.loading')} /></div>;
  return <FeeRecords {...data} />;
}

export default function GuardianFinancePage() {
  return (
    <Page roles={[UserRole.GUARDIAN]}>
      <Children title="fees" description="feesText">{(child) => <ChildFees child={child} />}</Children>
    </Page>
  );
}
