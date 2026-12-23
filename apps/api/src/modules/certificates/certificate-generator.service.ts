import { type ICertificate } from '@eta/types';
import { getSiteUrl } from '../../config/env.js';
import { buildPdf, canRenderInPdf, type PdfRect, type PdfText } from '../../common/pdf.js';
import { escapeHtml } from '../../common/text.js';

export interface GeneratedFile {
  body: Buffer;
  contentType: string;
  extension: 'pdf' | 'svg';
}

const NAVY: [number, number, number] = [0.027, 0.106, 0.231];
const BLUE: [number, number, number] = [0.027, 0.322, 0.71];
const GRAY: [number, number, number] = [0.33, 0.39, 0.47];

function details(certificate: ICertificate) {
  const { credentialSnapshot, certificateNumber, verificationCode, issuedAt } = certificate;
  return {
    studentName: credentialSnapshot.studentName,
    courseTitle: credentialSnapshot.courseTitle,
    signatories: (credentialSnapshot.authorizedSignatures ?? []).slice(0, 2),
    issued: new Date(issuedAt).toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }),
    certificateNumber,
    verifyUrl: `${getSiteUrl()}/certificate/verify/${verificationCode}`,
  };
}

export class CertificateGeneratorService {
  /**
   * Creates the certificate file. PDF is preferred; names the PDF fonts cannot draw
   * (Bangla, Arabic) produce an SVG, which uses the viewer's own fonts.
   */
  static generate(certificate: ICertificate): GeneratedFile {
    const { studentName, courseTitle, signatories } = details(certificate);
    const names = signatories.flatMap((signatory) => [signatory.name, signatory.title]);
    if (canRenderInPdf(studentName, courseTitle, ...names)) {
      return {
        body: this.generatePDFBuffer(certificate),
        contentType: 'application/pdf',
        extension: 'pdf',
      };
    }
    return {
      body: Buffer.from(this.generateSVG(certificate), 'utf-8'),
      contentType: 'image/svg+xml; charset=utf-8',
      extension: 'svg',
    };
  }

  static generatePDFBuffer(certificate: ICertificate): Buffer {
    const data = details(certificate);
    const rects: PdfRect[] = [
      { x: 28, y: 28, width: 786, height: 539, stroke: BLUE, lineWidth: 2 },
      { x: 36, y: 36, width: 770, height: 523, stroke: BLUE, lineWidth: 0.5 },
    ];
    const texts: PdfText[] = [
      { text: 'Exploratory Training Academy', y: 490, size: 18, bold: true, color: BLUE },
      { text: 'Certificate of Completion', y: 430, size: 34, bold: true, color: NAVY },
      { text: 'This certifies that', y: 380, size: 13, color: GRAY },
      { text: data.studentName, y: 335, size: 30, bold: true, color: NAVY },
      { text: 'has successfully completed', y: 298, size: 13, color: GRAY },
      { text: data.courseTitle, y: 260, size: 20, bold: true, color: NAVY },
      { text: `Issued ${data.issued}`, y: 222, size: 12, color: GRAY },
      { text: `Certificate number ${data.certificateNumber}`, y: 78, size: 10, color: GRAY },
      { text: `Verify at ${data.verifyUrl}`, y: 62, size: 9, color: GRAY },
    ];
    data.signatories.forEach((signatory, index) => {
      const x = index === 0 ? 120 : 520;
      rects.push({ x, y: 150, width: 200, height: 0.75, fill: GRAY });
      texts.push({ text: signatory.name, x, y: 133, size: 12, bold: true, color: NAVY });
      if (signatory.title) texts.push({ text: signatory.title, x, y: 118, size: 10, color: GRAY });
    });
    return buildPdf({
      width: 842,
      height: 595,
      title: `Certificate ${data.certificateNumber}`,
      rects,
      texts,
    });
  }

  static generateSVG(certificate: ICertificate): string {
    const data = details(certificate);
    const line = (text: string, y: number, size: number, color: string, bold = false) =>
      `<text x="421" y="${y}" text-anchor="middle" font-size="${size}" fill="${color}"${bold ? ' font-weight="700"' : ''}>${escapeHtml(text)}</text>`;
    const signatures = data.signatories
      .map((signatory, index) => {
        const x = index === 0 ? 120 : 520;
        return `<path d="M${x} 445h200" stroke="#546478"/><text x="${x}" y="462" font-size="12" font-weight="700" fill="#071B3B">${escapeHtml(signatory.name)}</text><text x="${x}" y="477" font-size="10" fill="#546478">${escapeHtml(signatory.title)}</text>`;
      })
      .join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 842 595" width="842" height="595" font-family="'Noto Sans', 'Noto Sans Bengali', 'Noto Sans Arabic', Helvetica, Arial, sans-serif">
<rect width="842" height="595" fill="#fff"/>
<rect x="28" y="28" width="786" height="539" fill="none" stroke="#0752B5" stroke-width="2"/>
<rect x="36" y="36" width="770" height="523" fill="none" stroke="#0752B5" stroke-width=".5"/>
${line('Exploratory Training Academy', 105, 18, '#0752B5', true)}
${line('Certificate of Completion', 165, 34, '#071B3B', true)}
${line('This certifies that', 215, 13, '#546478')}
${line(data.studentName, 260, 30, '#071B3B', true)}
${line('has successfully completed', 297, 13, '#546478')}
${line(data.courseTitle, 335, 20, '#071B3B', true)}
${line(`Issued ${data.issued}`, 373, 12, '#546478')}
${signatures}
${line(`Certificate number ${data.certificateNumber}`, 517, 10, '#546478')}
${line(`Verify at ${data.verifyUrl}`, 533, 9, '#546478')}
</svg>`;
  }
}
