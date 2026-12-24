"use client";

import { InvoiceStatus, type IInvoice, type IPayment } from '@eta/types';
import { useI18n } from '../../i18n';
import type { SiteTranslations } from '../../i18n/dictionaries/site';
import { DownloadButton } from '../ui/DownloadButton';
import { EmptyState } from '../ui/EmptyState';
import { Status } from '../ui/Status';

const STATUS_NAMES: Partial<Record<InvoiceStatus, keyof SiteTranslations>> = {
  [InvoiceStatus.UNPAID]: 'invUnpaid',
  [InvoiceStatus.PARTIALLY_PAID]: 'invPartial',
  [InvoiceStatus.WAIVED]: 'invWaived',
};

export function FeeRecords({ invoices, payments }: { invoices: IInvoice[]; payments: IPayment[] }) {
  const { t, formatDate, formatCurrency } = useI18n();
  if (invoices.length === 0) return <EmptyState title={t('site.noInvoices')} />;

  // Amounts in different currencies cannot be added together
  const due = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.status !== InvoiceStatus.WAIVED && invoice.balanceMinor > 0) {
      const currency = String(invoice.currency);
      due.set(currency, (due.get(currency) ?? 0) + invoice.balanceMinor);
    }
  }
  const statusName = (status: InvoiceStatus) =>
    status === InvoiceStatus.PAID
      ? t('status.paid')
      : status === InvoiceStatus.OVERDUE
        ? t('status.overdue')
        : status === InvoiceStatus.REFUNDED
          ? t('status.refunded')
          : t(`site.${STATUS_NAMES[status] ?? 'invUnpaid'}`);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-ink-2">{t('site.stillDue')}</p>
        <p className="text-2xl font-bold">
          {due.size === 0
            ? t('site.nothingDue')
            : [...due].map(([currency, amount]) => formatCurrency(amount, currency)).join(' + ')}
        </p>
        {due.size > 0 && <p className="mt-1 text-sm text-ink-2">{t('site.howToPay')}</p>}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('site.invoices')}</h2>
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {invoices.map((invoice) => {
            const money = (amount: number) => formatCurrency(amount, String(invoice.currency));
            const line = (name: string, amount: string, strong = false) => (
              <div className={`flex justify-between gap-6 ${strong ? 'font-semibold' : 'text-ink-2'}`}>
                <dt dir="auto">{name}</dt>
                <dd className="tabular-nums">{amount}</dd>
              </div>
            );
            return (
              <li key={invoice._id ?? invoice.id}>
                <details className="group">
                  <summary className="flex cursor-pointer flex-col gap-2 p-4 hover:bg-raised sm:flex-row sm:items-center sm:gap-6 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block font-semibold">{invoice.title}</span>
                      <span className="text-sm text-ink-2">{t('site.dueBy', { date: formatDate(invoice.dueDate) })}</span>
                    </span>
                    <span className="flex items-center justify-between gap-4">
                      <span className="tabular-nums sm:text-end">
                        <span className="block font-semibold">{money(invoice.totalAmountMinor)}</span>
                        {invoice.balanceMinor > 0 && invoice.balanceMinor !== invoice.totalAmountMinor && (
                          <span className="text-sm text-ink-2">{t('site.amountDue', { amount: money(invoice.balanceMinor) })}</span>
                        )}
                      </span>
                      <Status value={invoice.status} text={statusName(invoice.status)} />
                    </span>
                  </summary>
                  <dl className="space-y-1.5 border-t border-line p-4 text-sm sm:px-5">
                    {invoice.lineItems.map((item, index) => (
                      <div key={item._id ?? index}>{line(item.name, money(item.totalAmountMinor))}</div>
                    ))}
                    {invoice.discountMinor > 0 && line(t('site.discount'), `−${money(invoice.discountMinor)}`)}
                    {invoice.scholarshipMinor > 0 && line(t('site.scholarship'), `−${money(invoice.scholarshipMinor)}`)}
                    {line(t('site.total'), money(invoice.totalAmountMinor), true)}
                    {line(t('site.paid'), money(invoice.paidAmountMinor))}
                    <p className="bidi-ltr pt-1 text-xs text-ink-3">{invoice.invoiceNumber}</p>
                  </dl>
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      {payments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t('site.payments')}</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {payments.map((payment) => (
              <li key={payment._id ?? payment.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-5">
                <p>
                  <span className="block font-semibold tabular-nums">{formatCurrency(payment.amountMinor, String(payment.currency))}</span>
                  <span className="text-sm text-ink-2">{formatDate(payment.paidAt)}</span>
                </p>
                <DownloadButton
                  endpoint={`/finance/payments/${payment._id ?? payment.id}/receipt/pdf`}
                  filename={`receipt-${payment.receiptNumber}.pdf`}
                >
                  {t('site.receipt')}
                </DownloadButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
