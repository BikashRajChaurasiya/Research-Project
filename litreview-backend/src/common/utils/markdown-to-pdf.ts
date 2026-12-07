import PDFDocument from 'pdfkit';
type PdfDocument = InstanceType<typeof PDFDocument>;

const regularFont =
  require.resolve('@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff');
const boldFont =
  require.resolve('@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff');
const devanagariFont =
  require.resolve('@fontsource/noto-sans/files/noto-sans-devanagari-400-normal.woff');
const greekFont =
  require.resolve('@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff');
const cyrillicFont =
  require.resolve('@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff');

function writeText(
  doc: PdfDocument,
  text: string,
  options: Record<string, unknown> = {},
): void {
  const segments = text.match(
    /[\p{Script=Devanagari}\p{M}]+|[\p{Script=Greek}\p{M}]+|[\p{Script=Cyrillic}\p{M}]+|[^\p{Script=Devanagari}\p{Script=Greek}\p{Script=Cyrillic}\p{M}]+/gu,
  ) ?? [text];
  segments.forEach((segment, index) => {
    const font = /[\p{Script=Devanagari}\p{M}]/u.test(segment)
      ? 'NotoDevanagari'
      : /[\p{Script=Greek}\p{M}]/u.test(segment)
        ? 'NotoGreek'
        : /[\p{Script=Cyrillic}\p{M}]/u.test(segment)
          ? 'NotoCyrillic'
          : undefined;
    const { bold, x, y, ...layout } = options;
    const textOptions = {
      ...(index === 0 ? layout : {}),
      continued: index < segments.length - 1,
    };
    doc.font(font ?? (bold ? 'NotoSans-Bold' : 'NotoSans'));
    if (index === 0 && (typeof x === 'number' || typeof y === 'number')) {
      doc.text(
        segment,
        typeof x === 'number' ? x : doc.x,
        typeof y === 'number' ? y : doc.y,
        textOptions,
      );
    } else {
      doc.text(segment, textOptions);
    }
  });
}

function plainText(value: string): string {
  return value
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<[^>]+>/g, '');
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => plainText(cell.replace(/\\\|/g, '|').trim()));
}

function isSeparator(line: string): boolean {
  return /^\|?[\s|:-]+\|?$/.test(line) && line.includes('-');
}

function addTable(doc: PdfDocument, lines: string[], start: number): number {
  const rawRows: string[][] = [];
  let index = start;
  while (index < lines.length && lines[index].trim().startsWith('|')) {
    if (!isSeparator(lines[index])) rawRows.push(splitRow(lines[index]));
    index += 1;
  }
  if (!rawRows.length) return index;

  const count = Math.max(1, ...rawRows.map((row) => row.length));
  const columnWidth =
    (doc.page.width - doc.page.margins.left - doc.page.margins.right) / count;
  const widths = Array(count).fill(columnWidth) as number[];
  const drawRow = (cells: string[], header: boolean) => {
    const prepared = [...Array(count).keys()].map((col) => cells[col] || '—');
    doc.fontSize(8);
    const heights = prepared.map((cell, col) =>
      doc.heightOfString(cell, {
        width: widths[col] - 12,
        lineGap: 2,
      }),
    );
    const rowHeight = Math.max(28, ...heights.map((height) => height + 12));
    if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      if (!header) drawRow(rawRows[0], true);
    }
    let x = doc.page.margins.left;
    const y = doc.y;
    prepared.forEach((cell, col) => {
      doc.save();
      doc
        .rect(x, y, widths[col], rowHeight)
        .fillAndStroke(header ? '#e8eef2' : '#ffffff', '#cbd5dc');
      doc.restore();
      doc.fontSize(8).fillColor('#1f2933');
      writeText(doc, cell, {
        x: x + 6,
        y: y + 6,
        width: widths[col] - 12,
        height: rowHeight - 10,
        lineGap: 2,
        bold: header,
      });
      x += widths[col];
    });
    doc.y = y + rowHeight;
  };
  rawRows.forEach((row, rowIndex) => drawRow(row, rowIndex === 0));
  doc.moveDown(0.7);
  return index;
}

export function markdownToPdfStream(
  markdown: string,
  title: string,
  generatedAt = new Date(),
): PdfDocument {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 64, bottom: 56, left: 56, right: 56 },
    bufferPages: true,
  });
  doc.registerFont('NotoSans', regularFont);
  doc.registerFont('NotoSans-Bold', boldFont);
  doc.registerFont('NotoDevanagari', devanagariFont);
  doc.registerFont('NotoGreek', greekFont);
  doc.registerFont('NotoCyrillic', cyrillicFont);
  doc.font('NotoSans').fontSize(9).fillColor('#25313b');
  doc
    .font('NotoSans-Bold')
    .fontSize(23)
    .fillColor('#173b47')
    .text(plainText(title), { align: 'left' });
  doc
    .moveDown(0.25)
    .font('NotoSans')
    .fontSize(9)
    .fillColor('#65727c')
    .text(
      `Generated ${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(generatedAt)}`,
    );
  doc.moveDown(1.4);

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line || line === '---') {
      doc.moveDown(0.45);
      index += 1;
      continue;
    }
    if (line.startsWith('|')) {
      index = addTable(doc, lines, index);
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      doc
        .moveDown(level === 1 ? 0.8 : 0.55)
        .fontSize(level === 1 ? 16 : level === 2 ? 12 : 10)
        .fillColor('#173b47');
      writeText(doc, plainText(heading[2]), {
        paragraphGap: 4,
        keepTogether: true,
        bold: true,
      });
    } else if (/^>\s?/.test(line)) {
      doc.moveDown(0.3).fontSize(8).fillColor('#53616b');
      writeText(doc, plainText(line.replace(/^>\s?/, '')), {
        indent: 14,
        lineGap: 3,
      });
    } else if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const bullet = /^\d+\./.test(line) ? line.match(/^\d+\./)?.[0] : '•';
      doc.fontSize(9).fillColor('#25313b');
      writeText(
        doc,
        `${bullet}  ${plainText(line.replace(/^([-*]|\d+\.)\s+/, ''))}`,
        { indent: 10, lineGap: 3 },
      );
    } else {
      const image = line.match(
        /^!\[[^\]]*\]\((data:image\/(png|jpeg);base64,([^)]*))\)$/i,
      );
      if (image) {
        const bytes = Buffer.from(image[3], 'base64');
        try {
          doc.image(bytes, {
            fit: [doc.page.width - 112, 420],
            align: 'center',
          });
        } catch {
          doc
            .font('NotoSans')
            .fontSize(8)
            .text('[Image could not be rendered]');
        }
      } else {
        doc.fontSize(9).fillColor('#25313b');
        writeText(doc, plainText(line), { lineGap: 3, paragraphGap: 5 });
      }
    }
    index += 1;
  }

  const range = doc.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page += 1) {
    doc.switchToPage(page);
    const y = doc.page.height - 72;
    doc.fontSize(8).fillColor('#71808a');
    writeText(doc, plainText(title), {
      x: doc.page.margins.left,
      y,
      width: 340,
      lineBreak: false,
    });
    writeText(doc, `Page ${page + 1} of ${range.count}`, {
      x: doc.page.width - doc.page.margins.right - 110,
      y,
      width: 110,
      align: 'right',
      lineBreak: false,
    });
  }
  return doc;
}
