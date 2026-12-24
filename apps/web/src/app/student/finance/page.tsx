"use client";

import type { IInvoice, IPayment } from '@eta/types';
import { FeeRecords } from '../../../components/records/FeeRecords';
import { RecordPage } from '../../../components/records/RecordPage';
import { apiClient } from '../../../lib/api-client';

const load = () =>
  Promise.all([apiClient.get<IInvoice[]>('/finance/invoices/me'), apiClient.get<IPayment[]>('/finance/payments/me')]).then(
    ([invoices, payments]) => ({ invoices: invoices ?? [], payments: payments ?? [] }),
  );

export default function StudentFinancePage() {
  return (
    <RecordPage title="fees" description="feesText" load={load}>
      {(data) => <FeeRecords {...data} />}
    </RecordPage>
  );
}
