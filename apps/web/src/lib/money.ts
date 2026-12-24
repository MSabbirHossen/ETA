/** Used only when a record carries no currency of its own. */
export const DEFAULT_CURRENCY = process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || 'BDT';

/** Amounts are stored in the smallest unit (poisha, halala, cents). */
export function formatMoney(amountMinor: number, currency: string = DEFAULT_CURRENCY): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || DEFAULT_CURRENCY,
    currencyDisplay: 'code',
    minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
  })
    .format(amountMinor / 100)
    .replace(/\u00a0/g, ' ');
}

/** The currency shared by a list of records, or the default when it is empty. */
export function currencyOf(records: Array<{ currency?: string }>): string {
  return records.find((record) => record.currency)?.currency || DEFAULT_CURRENCY;
}
