/**
 * Minimal single-page PDF writer for receipts and certificates.
 *
 * It uses the built-in Helvetica fonts, which only cover Latin text. Callers must
 * check `canRenderInPdf` and offer another format for Bangla or Arabic names.
 */
export interface PdfText {
  text: string;
  y: number;
  size: number;
  bold?: boolean;
  /** RGB, each 0 to 1. */
  color?: [number, number, number];
  /** Left edge in points. Omit to center the line on the page. */
  x?: number;
}

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: [number, number, number];
  stroke?: [number, number, number];
  lineWidth?: number;
}

export function canRenderInPdf(...values: string[]): boolean {
  // eslint-disable-next-line no-control-regex
  return values.every((value) => /^[\x20-\x7e\xa0-\xff\u2013\u2014\u2018\u2019\u201c\u201d]*$/.test(value));
}

const WIN_ANSI: Record<string, string> = {
  '\u2013': '\x96',
  '\u2014': '\x97',
  '\u2018': '\x91',
  '\u2019': '\x92',
  '\u201c': '\x93',
  '\u201d': '\x94',
};

function encode(text: string): string {
  return text
    .replace(/[\u2013\u2014\u2018\u2019\u201c\u201d]/g, (char) => WIN_ANSI[char] ?? '?')
    .replace(/[^\x20-\x7e\x91-\x97\xa0-\xff]/g, '?')
    .replace(/[\\()]/g, (char) => `\\${char}`);
}

// Helvetica advance widths (per 1000 units) for ASCII 32-126.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

export function textWidth(text: string, size: number, bold = false): number {
  let units = 0;
  for (const char of text) units += HELVETICA[char.charCodeAt(0) - 32] ?? 556;
  return (units / 1000) * size * (bold ? 1.06 : 1);
}

export function buildPdf(options: {
  width: number;
  height: number;
  title: string;
  rects?: PdfRect[];
  texts: PdfText[];
}): Buffer {
  const { width, height, title, rects = [], texts } = options;
  const rgb = (color: [number, number, number]) => color.join(' ');

  const content = [
    ...rects.map((rect) => {
      const ops = [`${rect.lineWidth ?? 1} w`];
      if (rect.fill) ops.push(`${rgb(rect.fill)} rg`);
      if (rect.stroke) ops.push(`${rgb(rect.stroke)} RG`);
      ops.push(`${rect.x} ${rect.y} ${rect.width} ${rect.height} re`);
      ops.push(rect.fill && rect.stroke ? 'B' : rect.fill ? 'f' : 'S');
      return ops.join('\n');
    }),
    ...texts.map((line) => {
      // Shrink long names and titles to fit instead of letting them run off the page.
      const available = width - (line.x ?? 60) - 60;
      const natural = textWidth(line.text, line.size, line.bold);
      const size = natural > available ? (line.size * available) / natural : line.size;
      const x = line.x ?? (width - textWidth(line.text, size, line.bold)) / 2;
      return [
        'BT',
        `/${line.bold ? 'F1' : 'F2'} ${size.toFixed(2)} Tf`,
        `${rgb(line.color ?? [0, 0, 0])} rg`,
        `${x.toFixed(2)} ${line.y} Td`,
        `(${encode(line.text)}) Tj`,
        'ET',
      ].join('\n');
    }),
  ].join('\n');

  const font = (name: string) =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    font('Helvetica-Bold'),
    font('Helvetica'),
    `<< /Title (${encode(title)}) /Producer (ETA) >>`,
  ];

  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(body, 'latin1');
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}
