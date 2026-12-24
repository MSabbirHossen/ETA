"use client";

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  DiscountType,
  FeeItemType,
  FinanceCurrency,
  InvoiceStatus,
  PaymentMethod,
  RefundStatus,
  ScholarshipType,
  UserRole,
  type IBatch,
  type ICourse,
  type IFeeStructure,
  type IFinanceSummary,
  type IInvoice,
  type IPayment,
  type IRefund,
  type IScholarship,
} from '@eta/types';
import { ETALoader } from '../../../components/brand/ETALoader';
import { Page } from '../../../components/layout/Page';
import { DownloadButton } from '../../../components/ui/DownloadButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Notice, type NoticeMessage } from '../../../components/ui/Notice';
import { PageHeading } from '../../../components/ui/PageHeading';
import {
  RecordForm,
  dateFromToday,
  optional,
  people,
  text,
  type FormField,
  type FormValues,
} from '../../../components/ui/RecordForm';
import { Status } from '../../../components/ui/Status';
import { Tabs } from '../../../components/ui/Tabs';
import { useAuth } from '../../../context/AuthContext';
import { apiClient } from '../../../lib/api-client';
import { label } from '../../../lib/labels';
import { DEFAULT_CURRENCY, formatMoney } from '../../../lib/money';

type Tab = 'invoices' | 'payments' | 'refunds' | 'fees' | 'scholarships';
type Action =
  | { kind: 'invoice' }
  | { kind: 'fee' }
  | { kind: 'scholarship' }
  | { kind: 'payment'; invoice: IInvoice }
  | { kind: 'waive'; invoice: IInvoice }
  | { kind: 'refund'; payment: IPayment };

const idOf = (record: { _id?: string; id?: string }) => record._id ?? record.id ?? '';
const nameOf = (person: IInvoice['studentId'], fallback?: string) =>
  (typeof person === 'object' ? person?.name : undefined) ?? fallback ?? 'Deleted account';
const day = (value?: string) =>
  value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Not set';
const toMinor = (value: FormValues[string]) => Math.round(Number(text(value)) * 100);
const optionsOf = (values: string[]) => values.map((value) => ({ value, label: label(value) }));
const currencies = Object.values(FinanceCurrency).map((value) => ({ value, label: value }));

const MAX_FEE_ITEMS = 4;

export default function AdminFinancePage() {
  const { activeRole } = useAuth();
  const canManage = activeRole === UserRole.ADMIN || activeRole === UserRole.SUPER_ADMIN;
  const [tab, setTab] = useState<Tab>('invoices');
  const [summary, setSummary] = useState<IFinanceSummary | null>(null);
  const [invoices, setInvoices] = useState<IInvoice[]>([]);
  const [payments, setPayments] = useState<IPayment[]>([]);
  const [refunds, setRefunds] = useState<IRefund[]>([]);
  const [fees, setFees] = useState<IFeeStructure[]>([]);
  const [scholarships, setScholarships] = useState<IScholarship[]>([]);
  const [courses, setCourses] = useState<ICourse[]>([]);
  const [batches, setBatches] = useState<IBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [deciding, setDeciding] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([
        apiClient.get<IFinanceSummary>('/finance/summary'),
        apiClient.get<IInvoice[]>('/finance/invoices?limit=100'),
        apiClient.get<IPayment[]>('/finance/payments?limit=100'),
        apiClient.get<IRefund[]>('/finance/refunds'),
        apiClient.get<IFeeStructure[]>('/finance/fee-structures'),
        apiClient.get<IScholarship[]>('/finance/scholarships'),
        apiClient.get<ICourse[]>('/courses?limit=100'),
        apiClient.get<IBatch[]>('/batches?limit=100'),
      ]).then(([totals, invoiceList, paymentList, refundList, feeList, scholarshipList, courseList, batchList]) => {
        setSummary(totals);
        setInvoices(invoiceList ?? []);
        setPayments(paymentList ?? []);
        setRefunds(refundList ?? []);
        setFees(feeList ?? []);
        setScholarships(scholarshipList ?? []);
        setCourses(courseList ?? []);
        setBatches(batchList ?? []);
      }),
    [],
  );

  useEffect(() => {
    let active = true;
    load()
      .catch((err: Error) => active && setNotice({ type: 'error', text: err.message }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  const done = async (message: string) => {
    setAction(null);
    setNotice({ type: 'success', text: message });
    await load();
  };

  const decide = async (refund: IRefund, approved: boolean) => {
    setDeciding(true);
    try {
      await apiClient.post(`/finance/refunds/${idOf(refund)}/approve`, { approved });
      await done(approved ? 'Refund approved and taken off the payment.' : 'Refund declined.');
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'The refund could not be saved.' });
    } finally {
      setDeciding(false);
    }
  };

  const batchOptions = (values: FormValues) =>
    batches
      .filter((batch) => batch.courseId === values.courseId)
      .map((batch) => ({ value: batch._id, label: `${batch.batchName} (${batch.batchCode})` }));
  const courseOptions = courses.map((course) => ({ value: course._id, label: `${course.title} (${course.code})` }));

  function buildForm(current: Action): {
    title: string;
    intro?: ReactNode;
    fields: FormField[];
    initial: FormValues;
    submitLabel: string;
    onSubmit: (values: FormValues) => Promise<void>;
  } {
    switch (current.kind) {
      case 'invoice':
        return {
          title: 'New invoice',
          intro: fees.length === 0 ? 'There is no fee plan yet, so enter the amount here.' : undefined,
          submitLabel: 'Issue invoice',
          fields: [
            { name: 'student', label: 'Student', type: 'person', role: UserRole.STUDENT, required: true },
            { name: 'courseId', label: 'Course', type: 'select', half: true, options: courseOptions, emptyLabel: 'Not for a course', resets: ['batchId'] },
            { name: 'batchId', label: 'Batch', type: 'select', half: true, options: batchOptions, emptyLabel: 'No batch' },
            {
              name: 'feeStructureId',
              label: 'Fee plan',
              type: 'select',
              emptyLabel: 'Enter an amount instead',
              options: fees.map((fee) => ({ value: idOf(fee), label: `${fee.name}, ${formatMoney(fee.totalAmountMinor, String(fee.currency))}` })),
            },
            { name: 'amount', label: 'Amount', type: 'number', half: true, min: 0.01, step: '0.01', hint: 'Used only when no fee plan is chosen.' },
            { name: 'currency', label: 'Currency', type: 'select', required: true, half: true, options: currencies },
            {
              name: 'scholarshipId',
              label: 'Scholarship',
              type: 'select',
              emptyLabel: 'None',
              options: scholarships.filter((item) => item.status === 'ACTIVE').map((item) => ({ value: idOf(item), label: item.title })),
            },
            { name: 'title', label: 'Title', half: true, maxLength: 200, hint: 'For example Tuition, first term' },
            { name: 'dueDate', label: 'Due date', type: 'date', required: true, half: true },
          ],
          initial: { student: [], courseId: '', batchId: '', feeStructureId: '', amount: '', currency: DEFAULT_CURRENCY, scholarshipId: '', title: '', dueDate: dateFromToday(14) },
          onSubmit: async (values) => {
            const amountMinor = toMinor(values.amount);
            if (!values.feeStructureId && !(amountMinor > 0)) {
              throw new Error('Choose a fee plan or enter an amount.');
            }
            await apiClient.post('/finance/invoices', {
              studentId: people(values.student)[0],
              courseId: optional(values.courseId),
              batchId: optional(values.batchId),
              feeStructureId: optional(values.feeStructureId),
              scholarshipId: optional(values.scholarshipId),
              title: optional(values.title),
              currency: values.currency,
              dueDate: text(values.dueDate),
              lineItems: values.feeStructureId
                ? undefined
                : [{ name: optional(values.title) ?? 'Tuition', itemType: FeeItemType.TUITION, unitAmountMinor: amountMinor, quantity: 1 }],
            });
            await done('Invoice issued.');
          },
        };
      case 'fee':
        return {
          title: 'New fee plan',
          submitLabel: 'Save fee plan',
          fields: [
            { name: 'name', label: 'Name', required: true, half: true, maxLength: 150 },
            { name: 'code', label: 'Code', required: true, half: true, maxLength: 50 },
            { name: 'courseId', label: 'Course', type: 'select', half: true, options: courseOptions, emptyLabel: 'Any course' },
            { name: 'currency', label: 'Currency', type: 'select', required: true, half: true, options: currencies },
            ...Array.from({ length: MAX_FEE_ITEMS }, (_, index): FormField[] => [
              { name: `item${index}`, label: `Fee ${index + 1}`, type: 'select', half: true, required: index === 0, emptyLabel: 'None', options: optionsOf(Object.values(FeeItemType)) },
              { name: `amount${index}`, label: 'Amount', type: 'number', half: true, required: index === 0, min: 0, step: '0.01' },
            ]).flat(),
          ],
          initial: { name: '', code: '', courseId: '', currency: DEFAULT_CURRENCY, item0: FeeItemType.TUITION, amount0: '', item1: '', amount1: '', item2: '', amount2: '', item3: '', amount3: '' },
          onSubmit: async (values) => {
            const items = Array.from({ length: MAX_FEE_ITEMS }, (_, index) => index)
              .filter((index) => values[`item${index}`])
              .map((index) => ({
                name: label(text(values[`item${index}`])),
                itemType: values[`item${index}`],
                amountMinor: toMinor(values[`amount${index}`]),
              }));
            await apiClient.post('/finance/fee-structures', {
              name: text(values.name),
              code: text(values.code),
              courseId: optional(values.courseId),
              currency: values.currency,
              items,
              effectiveFrom: new Date().toISOString(),
            });
            await done('Fee plan saved.');
          },
        };
      case 'scholarship':
        return {
          title: 'New scholarship',
          submitLabel: 'Save scholarship',
          fields: [
            { name: 'title', label: 'Name', required: true, half: true, maxLength: 150 },
            { name: 'code', label: 'Code', required: true, half: true, maxLength: 50 },
            { name: 'type', label: 'Reason', type: 'select', required: true, half: true, options: optionsOf(Object.values(ScholarshipType)) },
            { name: 'percent', label: 'Discount (%)', type: 'number', required: true, half: true, min: 1, max: 100 },
            { name: 'student', label: 'Only for this student', type: 'person', role: UserRole.STUDENT },
            { name: 'courseId', label: 'Only for this course', type: 'select', options: courseOptions, emptyLabel: 'Any course' },
            { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 },
          ],
          initial: { title: '', code: '', type: ScholarshipType.MERIT, percent: '', student: [], courseId: '', notes: '' },
          onSubmit: async (values) => {
            await apiClient.post('/finance/scholarships', {
              title: text(values.title),
              code: text(values.code),
              type: values.type,
              discountType: DiscountType.PERCENTAGE,
              discountValue: Number(values.percent),
              studentId: people(values.student)[0],
              courseId: optional(values.courseId),
              notes: optional(values.notes),
            });
            await done('Scholarship saved.');
          },
        };
      case 'payment': {
        const { invoice } = current;
        return {
          title: 'Record a payment',
          intro: `${invoice.invoiceNumber} for ${nameOf(invoice.studentId, invoice.studentName)}. ${formatMoney(invoice.balanceMinor, String(invoice.currency))} is still due.`,
          submitLabel: 'Record payment',
          fields: [
            { name: 'amount', label: `Amount (${invoice.currency})`, type: 'number', required: true, half: true, min: 0.01, max: invoice.balanceMinor / 100, step: '0.01' },
            { name: 'method', label: 'Paid by', type: 'select', required: true, half: true, options: optionsOf([PaymentMethod.CASH, PaymentMethod.BANK_TRANSFER, PaymentMethod.CARD, PaymentMethod.ONLINE_GATEWAY]) },
            { name: 'reference', label: 'Reference', maxLength: 200, hint: 'Bank slip or transaction number' },
            { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 },
          ],
          initial: { amount: String(invoice.balanceMinor / 100), method: PaymentMethod.BANK_TRANSFER, reference: '', notes: '' },
          onSubmit: async (values) => {
            await apiClient.post('/finance/payments', {
              invoiceId: idOf(invoice),
              amountMinor: toMinor(values.amount),
              paymentMethod: values.method,
              reference: optional(values.reference),
              notes: optional(values.notes),
            });
            await done('Payment recorded. The receipt is under Payments.');
          },
        };
      }
      case 'waive': {
        const { invoice } = current;
        return {
          title: 'Waive an invoice',
          intro: `${nameOf(invoice.studentId, invoice.studentName)} will no longer owe ${formatMoney(invoice.balanceMinor, String(invoice.currency))} on ${invoice.invoiceNumber}. This cannot be undone.`,
          submitLabel: 'Waive invoice',
          fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true, maxLength: 500 }],
          initial: { reason: '' },
          onSubmit: async (values) => {
            await apiClient.post(`/finance/invoices/${idOf(invoice)}/waive`, { reason: text(values.reason) });
            await done('Invoice waived.');
          },
        };
      }
      case 'refund': {
        const { payment } = current;
        return {
          title: 'Ask for a refund',
          intro: `Payment ${payment.paymentNumber} of ${formatMoney(payment.amountMinor, String(payment.currency))}. The refund counts once it is approved under Refunds.`,
          submitLabel: 'Send for approval',
          fields: [
            { name: 'amount', label: `Amount (${payment.currency})`, type: 'number', required: true, min: 0.01, max: payment.amountMinor / 100, step: '0.01' },
            { name: 'reason', label: 'Reason', type: 'textarea', required: true, minLength: 3, maxLength: 500 },
          ],
          initial: { amount: String(payment.amountMinor / 100), reason: '' },
          onSubmit: async (values) => {
            await apiClient.post('/finance/refunds', {
              paymentId: idOf(payment),
              amountMinor: toMinor(values.amount),
              reason: text(values.reason),
            });
            setTab('refunds');
            await done('Refund sent for approval.');
          },
        };
      }
    }
  }

  const term = search.trim().toLowerCase();
  const shownInvoices = invoices.filter(
    (invoice) =>
      (!status || invoice.status === status) &&
      (!term ||
        invoice.invoiceNumber.toLowerCase().includes(term) ||
        nameOf(invoice.studentId, invoice.studentName).toLowerCase().includes(term)),
  );
  const pendingRefunds = refunds.filter((refund) => refund.status === RefundStatus.PENDING);
  const paymentNumber = (id: string) => payments.find((payment) => idOf(payment) === id)?.paymentNumber ?? 'Payment';

  const link = 'rounded-lg px-2 py-1.5 text-sm font-semibold text-accent hover:bg-raised disabled:opacity-50';
  const list = 'divide-y divide-line rounded-xl border border-line bg-surface';
  const add: Partial<Record<Tab, { kind: 'invoice' | 'fee' | 'scholarship'; name: string }>> = {
    invoices: { kind: 'invoice', name: 'New invoice' },
    fees: { kind: 'fee', name: 'New fee plan' },
    scholarships: { kind: 'scholarship', name: 'New scholarship' },
  };
  const adding = canManage ? add[tab] : undefined;
  const form = action && buildForm(action);

  return (
    <Page roles={[UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <PageHeading title="Fees and payments" description="Issue invoices, record what was paid and handle refunds.">
        {adding && (
          <button
            type="button"
            onClick={() => setAction({ kind: adding.kind })}
            className="btn-brand-primary rounded-lg px-4 py-2 text-sm"
          >
            {adding.name}
          </button>
        )}
      </PageHeading>
      {notice && <Notice type={notice.type}>{notice.text}</Notice>}

      {loading ? (
        <div className="flex justify-center py-20"><ETALoader size="md" label="Loading payments" /></div>
      ) : (
        <>
          {summary && (
            <dl className="flex flex-wrap gap-x-10 gap-y-4">
              {[
                ['Invoiced', formatMoney(summary.totalInvoicedMinor, summary.currency)],
                ['Collected', formatMoney(summary.totalCollectedMinor, summary.currency)],
                ['Still due', formatMoney(summary.totalOutstandingMinor, summary.currency)],
                ['Refunded', formatMoney(summary.totalRefundedMinor, summary.currency)],
                ['Overdue invoices', String(summary.overdueInvoicesCount)],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-xs text-ink-2">{name}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <Tabs
            label="Section"
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'invoices', name: 'Invoices', count: invoices.length },
              { id: 'payments', name: 'Payments', count: payments.length },
              { id: 'refunds', name: 'Refunds', count: pendingRefunds.length || undefined },
              { id: 'fees', name: 'Fee plans', count: fees.length },
              { id: 'scholarships', name: 'Scholarships', count: scholarships.length },
            ]}
          />

          {tab === 'invoices' && (
            <>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search invoices"
                  placeholder="Student or invoice number"
                  className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-sm sm:max-w-sm"
                />
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  aria-label="Status"
                  className="rounded-lg border border-line-strong bg-field px-3 py-2 text-sm"
                >
                  <option value="">All invoices</option>
                  {optionsOf(Object.values(InvoiceStatus)).map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              {shownInvoices.length === 0 ? (
                <EmptyState
                  title={invoices.length ? 'No invoice matches' : 'No invoices yet'}
                  description={invoices.length ? 'Change the search or the status.' : 'Issue the first invoice to a student.'}
                />
              ) : (
                <ul className={list}>
                  {shownInvoices.map((invoice) => (
                    <li key={idOf(invoice)} className="flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:gap-6">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{nameOf(invoice.studentId, invoice.studentName)}</p>
                        <p className="text-sm text-ink-2">
                          {invoice.title}, <span className="bidi-ltr">{invoice.invoiceNumber}</span>, due {day(invoice.dueDate)}
                        </p>
                      </div>
                      <p className="text-sm tabular-nums md:text-end">
                        <span className="block font-semibold">{formatMoney(invoice.totalAmountMinor, String(invoice.currency))}</span>
                        {invoice.balanceMinor > 0 && (
                          <span className="text-ink-2">{formatMoney(invoice.balanceMinor, String(invoice.currency))} due</span>
                        )}
                      </p>
                      <div className="flex items-center gap-1 md:w-72 md:justify-end">
                        <span className="me-auto md:me-2"><Status value={invoice.status} /></span>
                        {invoice.balanceMinor > 0 && invoice.status !== InvoiceStatus.WAIVED && canManage && (
                          <>
                            <button type="button" className={link} onClick={() => setAction({ kind: 'waive', invoice })}>Waive</button>
                            <button type="button" className={link} onClick={() => setAction({ kind: 'payment', invoice })}>Record payment</button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === 'payments' &&
            (payments.length === 0 ? (
              <EmptyState title="No payments yet" description="Record a payment from the invoice it settles." />
            ) : (
              <ul className={list}>
                {payments.map((payment) => (
                  <li key={idOf(payment)} className="flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:gap-6">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{nameOf(payment.studentId, payment.studentName)}</p>
                      <p className="text-sm text-ink-2">
                        {label(payment.paymentMethod)}, {day(payment.paidAt)}
                        {payment.reference && <>, <span className="bidi-ltr">{payment.reference}</span></>}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{formatMoney(payment.amountMinor, String(payment.currency))}</p>
                    <div className="-mx-2 flex items-center gap-1 md:mx-0">
                      <DownloadButton
                        endpoint={`/finance/payments/${idOf(payment)}/receipt/pdf`}
                        filename={`receipt-${payment.receiptNumber}.pdf`}
                      >
                        Receipt
                      </DownloadButton>
                      {canManage && (
                        <button type="button" className={link} onClick={() => setAction({ kind: 'refund', payment })}>Refund</button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ))}

          {tab === 'refunds' &&
            (refunds.length === 0 ? (
              <EmptyState title="No refunds" description="Ask for a refund from the payment it belongs to." />
            ) : (
              <ul className={list}>
                {refunds.map((refund) => (
                  <li key={idOf(refund)} className="flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:gap-6">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold tabular-nums">{formatMoney(refund.amountMinor, String(refund.currency))}</p>
                      <p className="text-sm text-ink-2">
                        {paymentNumber(refund.paymentId)}, {day(refund.createdAt)}. {refund.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="me-auto md:me-2"><Status value={refund.status} /></span>
                      {refund.status === RefundStatus.PENDING && canManage && (
                        <>
                          <button type="button" className={link} disabled={deciding} onClick={() => decide(refund, false)}>Decline</button>
                          <button type="button" className={link} disabled={deciding} onClick={() => decide(refund, true)}>Approve</button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ))}

          {tab === 'fees' &&
            (fees.length === 0 ? (
              <EmptyState title="No fee plans yet" description="A fee plan fills in the amounts when you issue an invoice." />
            ) : (
              <ul className={list}>
                {fees.map((fee) => (
                  <li key={idOf(fee)} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{fee.name} <span className="font-normal text-ink-3">{fee.code}</span></p>
                      <p className="text-sm text-ink-2">
                        {fee.items.map((item) => `${item.name} ${formatMoney(item.amountMinor, String(fee.currency))}`).join(', ')}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{formatMoney(fee.totalAmountMinor, String(fee.currency))}</p>
                    <Status value={fee.status} />
                  </li>
                ))}
              </ul>
            ))}

          {tab === 'scholarships' &&
            (scholarships.length === 0 ? (
              <EmptyState title="No scholarships yet" description="A scholarship takes a percentage off an invoice when you choose it." />
            ) : (
              <ul className={list}>
                {scholarships.map((item) => (
                  <li key={idOf(item)} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{item.title} <span className="font-normal text-ink-3">{item.code}</span></p>
                      <p className="text-sm text-ink-2">{label(item.type)}{item.notes ? `. ${item.notes}` : ''}</p>
                    </div>
                    <p className="text-sm font-semibold">
                      {item.discountType === DiscountType.PERCENTAGE ? `${item.discountValue}% off` : `${formatMoney(item.discountValue)} off`}
                    </p>
                    <Status value={item.status} />
                  </li>
                ))}
              </ul>
            ))}
        </>
      )}

      {form && action && <RecordForm key={action.kind} {...form} onClose={() => setAction(null)} />}
    </Page>
  );
}
