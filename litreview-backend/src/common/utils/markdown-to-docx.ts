import { Document, Packer, Paragraph, HeadingLevel, TextRun, Table, TableRow, TableCell, WidthType } from 'docx';

function parseInlineBold(text: string): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part) =>
    part.startsWith('**') && part.endsWith('**')
      ? new TextRun({ text: part.slice(2, -2), bold: true })
      : new TextRun({ text: part }),
  );
}

function parseTable(lines: string[], startIndex: number): { table: Table; nextIndex: number } {
  const rows: string[][] = [];
  let i = startIndex;
  while (i < lines.length && lines[i].trim().startsWith('|')) {
    const raw = lines[i].trim();
    // skip separator row like |---|---|
    if (!/^\|[\s-:|]+\|$/.test(raw)) {
      const cells = raw.split('|').slice(1, -1).map((c) => c.trim());
      rows.push(cells);
    }
    i++;
  }

  const tableRows = rows.map(
    (cells, rowIdx) =>
      new TableRow({
        children: cells.map(
          (cell) =>
            new TableCell({
              width: { size: 100 / cells.length, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ children: parseInlineBold(cell), heading: rowIdx === 0 ? undefined : undefined })],
              shading: rowIdx === 0 ? { fill: 'E6E9EC' } : undefined,
            }),
        ),
      }),
  );

  return {
    table: new Table({ rows: tableRows, width: { size: 100, type: WidthType.PERCENTAGE } }),
    nextIndex: i,
  };
}

export async function markdownToDocxBuffer(markdown: string, title: string): Promise<Buffer> {
  const lines = markdown.split('\n');
  const children: (Paragraph | Table)[] = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
  ];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('|')) {
      const { table, nextIndex } = parseTable(lines, i);
      children.push(table);
      children.push(new Paragraph({ text: '' }));
      i = nextIndex;
      continue;
    }

    if (!trimmed) {
      children.push(new Paragraph({ text: '' }));
    } else if (trimmed.startsWith('# ')) {
      children.push(new Paragraph({ text: trimmed.slice(2), heading: HeadingLevel.HEADING_1 }));
    } else if (trimmed.startsWith('## ')) {
      children.push(new Paragraph({ text: trimmed.slice(3), heading: HeadingLevel.HEADING_2 }));
    } else if (trimmed.startsWith('### ')) {
      children.push(new Paragraph({ text: trimmed.slice(4), heading: HeadingLevel.HEADING_3 }));
    } else if (trimmed.startsWith('> ')) {
      children.push(new Paragraph({ children: parseInlineBold(trimmed.slice(2)).map((r) => new TextRun({ ...r, italics: true })) }));
    } else if (trimmed.startsWith('- ')) {
      children.push(new Paragraph({ children: parseInlineBold(trimmed.slice(2)), bullet: { level: 0 } }));
    } else if (trimmed === '---') {
      children.push(new Paragraph({ text: '' }));
    } else {
      children.push(new Paragraph({ children: parseInlineBold(trimmed) }));
    }
    i++;
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}