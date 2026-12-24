import { type IReceipt } from '@eta/types';
import { buildPdf, type PdfText } from '../../common/pdf.js';

export class ReceiptGeneratorService {
  static generatePDFBuffer(receipt: IReceipt): Buffer {
    const amount = `${receipt.currency} ${(receipt.amountMinor / 100).toFixed(2)}`;
    const paidOn = new Date(receipt.paidAt).toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const rows: Array<[string, string]> = [
      ['Receipt number', receipt.receiptNumber],
      ['Student', printable(receipt.studentName) ?? receipt.studentEmail ?? 'See invoice'],
      ['For', printable(receipt.courseTitle) ?? 'Tuition and fees'],
      ['Invoice', receipt.invoiceNumber],
      ['Payment reference', receipt.paymentNumber],
      ['Payment method', receipt.paymentMethod.replace(/_/g, ' ').toLowerCase()],
      ['Date paid', paidOn],
    ];
    const texts: PdfText[] = [
      { text: 'Exploratory Training Academy', x: 60, y: 710, size: 18, bold: true, color: [0.027, 0.322, 0.71] },
      { text: 'Payment receipt', x: 60, y: 680, size: 13, color: [0.33, 0.39, 0.47] },
      ...rows.flatMap(([label, value], index): PdfText[] => {
        const y = 620 - index * 28;
        return [
          { text: label, x: 60, y, size: 11, color: [0.33, 0.39, 0.47] },
          { text: value, x: 200, y, size: 11, color: [0.027, 0.106, 0.231] },
        ];
      }),
      { text: 'Amount paid', x: 60, y: 385, size: 12, bold: true, color: [0.027, 0.106, 0.231] },
      { text: amount, x: 200, y: 385, size: 18, bold: true, color: [0.027, 0.106, 0.231] },
    ];
    return buildPdf({
      width: 612,
      height: 792,
      title: `Receipt ${receipt.receiptNumber}`,
      rects: [{ x: 60, y: 415, width: 492, height: 0.75, fill: [0.8, 0.84, 0.88] }],
      texts,
    });
  }
}

/** Latin text only: the built-in PDF fonts cannot draw Bangla or Arabic. */
function printable(value: string | undefined): string | undefined {
  return value && /^[\x20-\x7e\xa0-\xff]+$/.test(value) ? value : undefined;
}
