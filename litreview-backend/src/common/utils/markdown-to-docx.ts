import {
  Document,
  BorderStyle,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from 'docx';

function parseInline(text: string): ParagraphChild[] {
  const pattern =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  const runs: ParagraphChild[] = [];
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const value = match[0];
    const index = match.index ?? 0;
    if (index > cursor) runs.push(new TextRun(text.slice(cursor, index)));
    if (value.startsWith('**')) {
      runs.push(new TextRun({ text: value.slice(2, -2), bold: true }));
    } else if (value.startsWith('*')) {
      runs.push(new TextRun({ text: value.slice(1, -1), italics: true }));
    } else if (value.startsWith('`')) {
      runs.push(
        new TextRun({
          text: value.slice(1, -1),
          font: 'Courier New',
          shading: { fill: 'EEF1F3' },
        }),
      );
    } else {
      const link = value.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (link) {
        runs.push(
          new ExternalHyperlink({
            link: link[2],
            children: [
              new TextRun({ text: link[1], color: '0F6D66', underline: {} }),
            ],
          }),
        );
      } else {
        runs.push(new TextRun(value));
      }
    }
    cursor = index + value.length;
  }
  if (cursor < text.length) runs.push(new TextRun(text.slice(cursor)));
  return runs.length ? runs : [new TextRun('')];
}

function parseTable(
  lines: string[],
  startIndex: number,
): { table: Table; nextIndex: number } {
  const rows: string[][] = [];
  let index = startIndex;
  while (index < lines.length && lines[index].trim().startsWith('|')) {
    const line = lines[index].trim();
    if (!/^\|[\s-:|]+\|$/.test(line)) {
      rows.push(
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim()),
      );
    }
    index += 1;
  }

  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  const tableRows = rows.map(
    (cells, rowIndex) =>
      new TableRow({
        children: Array.from(
          { length: columnCount },
          (_, columnIndex) =>
            new TableCell({
              width: { size: 100 / columnCount, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  children: parseInline(cells[columnIndex] ?? ''),
                }),
              ],
              ...(rowIndex === 0 ? { shading: { fill: 'E6E9EC' } } : {}),
            }),
        ),
      }),
  );

  return {
    table: new Table({
      rows: tableRows,
      width: { size: 100, type: WidthType.PERCENTAGE },
    }),
    nextIndex: index,
  };
}

export async function markdownToDocxBuffer(
  markdown: string,
  title: string,
): Promise<Buffer> {
  const lines = markdown.split('\n');
  const children: (Paragraph | Table)[] = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
  ];

  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }
    if (line.startsWith('|')) {
      const result = parseTable(lines, index);
      children.push(result.table, new Paragraph({ text: '' }));
      index = result.nextIndex;
      continue;
    }
    if (line.startsWith('# ')) {
      children.push(
        new Paragraph({
          children: parseInline(line.slice(2)),
          heading: HeadingLevel.HEADING_1,
        }),
      );
    } else if (line.startsWith('## ')) {
      children.push(
        new Paragraph({
          children: parseInline(line.slice(3)),
          heading: HeadingLevel.HEADING_2,
        }),
      );
    } else if (line.startsWith('### ')) {
      children.push(
        new Paragraph({
          children: parseInline(line.slice(4)),
          heading: HeadingLevel.HEADING_3,
        }),
      );
    } else if (line.startsWith('> ')) {
      children.push(
        new Paragraph({
          children: parseInline(line.slice(2)),
          indent: { left: 360 },
          border: {
            left: {
              color: 'B08D57',
              size: 18,
              space: 8,
              style: BorderStyle.SINGLE,
            },
          },
        }),
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      children.push(
        new Paragraph({
          children: parseInline(line.slice(2)),
          bullet: { level: 0 },
        }),
      );
    } else if (/^\d+\.\s/.test(line)) {
      children.push(
        new Paragraph({
          children: parseInline(line.replace(/^\d+\.\s/, '')),
          indent: { left: 360 },
        }),
      );
    } else if (line !== '---') {
      children.push(
        new Paragraph({
          children: parseInline(line),
          spacing: { after: 120, line: 320 },
        }),
      );
    }
    index += 1;
  }

  const doc = new Document({
    creator: 'LitReview',
    title,
    description: 'AI-assisted literature-based research paper draft',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1100, bottom: 1100, left: 1200, right: 1200 },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(doc);
}
