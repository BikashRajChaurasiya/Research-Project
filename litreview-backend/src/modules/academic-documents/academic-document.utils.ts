export interface AcademicSource {
  title: string;
  authors: string | null;
  year: number | null;
  journal: string | null;
  doi: string | null;
  abstract: string | null;
  origin: string;
}

export interface CitedSource extends AcademicSource {
  marker: string;
}

function splitOpenAlexAuthors(value: string): string[] {
  return value
    .split(/,\s*/)
    .map((name) => name.trim())
    .filter(Boolean);
}

function toApaName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? fullName;
  const surname = parts.at(-1) ?? '';
  const initials = parts
    .slice(0, -1)
    .map((part) => `${part.replace(/[^\p{L}]/gu, '').charAt(0)}.`)
    .filter((initial) => initial !== '.');
  return initials.length ? `${surname}, ${initials.join(' ')}` : surname;
}

function authorNames(source: AcademicSource): string[] {
  if (!source.authors?.trim()) return [];
  if (source.origin === 'AUTO_SEARCH') {
    return splitOpenAlexAuthors(source.authors).map(toApaName);
  }
  if (/\bet al\.?$/i.test(source.authors.trim())) {
    return [source.authors.trim()];
  }
  return source.authors
    .split(/\s*;\s*|\s+and\s+/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

function firstAuthorSurname(source: AcademicSource): string | null {
  const first = authorNames(source)[0];
  if (!first) return null;
  if (first.includes(',')) return first.split(',')[0].trim();
  const words = first
    .replace(/\bet al\.?$/i, '')
    .trim()
    .split(/\s+/);
  return words.at(-1) ?? null;
}

function shortTitle(title: string): string {
  const words = title
    .replace(/[\s.,;:!?]+$/, '')
    .split(/\s+/)
    .slice(0, 6);
  return words.join(' ');
}

export function apaInTextCitation(source: AcademicSource): string {
  const names = authorNames(source);
  const year = source.year?.toString() ?? 'n.d.';
  if (!names.length) return `("${shortTitle(source.title)}," ${year})`;
  const surname = firstAuthorSurname(source) ?? names[0];
  if (names.length > 2 || /\bet al\.?$/i.test(names[0])) {
    return `(${surname} et al., ${year})`;
  }
  if (names.length === 2) {
    const second = names[1].includes(',')
      ? names[1].split(',')[0].trim()
      : names[1].split(/\s+/).at(-1);
    return `(${surname} & ${second}, ${year})`;
  }
  return `(${surname}, ${year})`;
}

function apaReferenceAuthors(source: AcademicSource): string {
  const names = authorNames(source);
  if (!names.length) return '';
  if (names.length <= 20) {
    return names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`;
  }
  return `${names.slice(0, 19).join(', ')}, . . . ${names.at(-1)}`;
}

export function apaReference(source: AcademicSource): string {
  const authors = apaReferenceAuthors(source);
  const year = source.year?.toString() ?? 'n.d.';
  const title = source.title.trim().replace(/[.\s]+$/, '');
  const journal = source.journal?.trim().replace(/[.\s]+$/, '');
  const doi = source.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  const authorYear = authors ? `${authors} (${year}).` : `${title} (${year}).`;
  const titlePart = authors ? `${title}.` : '';
  const journalPart = journal ? ` *${journal}*.` : '';
  const doiPart = doi ? ` https://doi.org/${doi}` : '';
  return `${authorYear}${titlePart ? ` ${titlePart}` : ''}${journalPart}${doiPart}`;
}

export function resolveCitations(
  text: string,
  sources: CitedSource[],
): { content: string; references: string[] } {
  const byMarker = new Map(sources.map((source) => [source.marker, source]));
  const used = new Set<string>();
  const citationPattern = /\[(S\d+)\]/g;
  for (const match of text.matchAll(citationPattern)) {
    const marker = match[1];
    if (!byMarker.has(marker)) {
      throw new Error(`The draft cited an unknown source marker: ${marker}`);
    }
    used.add(marker);
  }
  if (!used.size) {
    throw new Error(
      'The draft did not contain verifiable source markers. Generate it again.',
    );
  }
  const content = text.replace(citationPattern, (marker) => {
    const source = byMarker.get(marker.slice(1, -1));
    return source ? apaInTextCitation(source) : marker;
  });
  const references = sources
    .filter((source) => used.has(source.marker))
    .map(apaReference);
  return { content, references };
}

export function protectThesisWithoutData(text: string): string {
  const chapterFour = /^#{1,3}\s*chapter\s*(?:4|iv)\b[^\n]*$/im;
  const match = chapterFour.exec(text);
  if (!match || match.index === undefined) {
    throw new Error(
      'The thesis draft is missing its Chapter 4 marker. Generate it again.',
    );
  }
  const chapterOneToThree = text.slice(0, match.index).trim();
  if (
    !/^#{1,3}\s*chapter\s*1\b[^\n]*$/im.test(chapterOneToThree) ||
    !/^#{1,3}\s*chapter\s*2\b[^\n]*$/im.test(chapterOneToThree) ||
    !/^#{1,3}\s*chapter\s*3\b[^\n]*$/im.test(chapterOneToThree)
  ) {
    throw new Error(
      'The thesis draft must include Chapters 1, 2, and 3 before Chapter 4. Generate it again.',
    );
  }
  return `${chapterOneToThree}

## Chapter 4: Results and Findings

**PENDING: No approved study dataset or field results are available in this project.** Do not treat this chapter as completed research. To complete it, provide the ethics-approved study protocol, participant flow, de-identified data or analysis outputs, and the researcher’s verified results. Do not enter simulated participants, quotations, measurements, or findings.

## Chapter 5: Discussion, Conclusion, and Recommendations

**PENDING: Complete this chapter after Chapter 4 has been written from verified study data.** Interpret actual results against the research questions and cited literature, report limitations, and make recommendations supported by the evidence. No empirical conclusion can be made from the current project materials.

## Thesis completion status and information still needed

- Confirm the operational definition of “left-behind,” study site, and institutional thesis format.
- Provide the approved protocol and ethics-review status before any participant recruitment or data collection.
- Confirm the target population, sampling plan, instruments, languages, budget, and timeline.
- Provide actual approved data and analysis outputs to complete Chapters 4 and 5.
- Check source metadata, in-text citations, and institutional formatting before submission.
`;
}

export function validateTermPaperStructure(text: string): void {
  const lines = text.split(/\r?\n/);
  const headings: string[] = [];
  for (const line of lines) {
    const match = /^#{1,3}\s+(.+)$/.exec(line);
    if (match?.[1]) headings.push(match[1].toLowerCase());
  }
  const required = [
    'abstract',
    'introduction',
    'method',
    'discussion',
    'research gap',
    'conclusion',
    'acknowledg',
    'data availability',
    'information still needed',
  ];
  const missing = required.filter(
    (section) => !headings.some((heading) => heading.includes(section)),
  );
  if (
    !headings.some(
      (heading) =>
        heading.includes('results') ||
        heading.includes('thematic literature review'),
    )
  ) {
    missing.push('results or thematic literature review');
  }
  if (missing.length) {
    throw new Error(
      `The term-paper draft is missing required sections: ${missing.join(', ')}. Generate it again.`,
    );
  }

  const abstractHeadingIndex = lines.findIndex((line) =>
    /^#{1,3}\s+(?:\d+[.)]?\s*)?abstract\b/i.test(line),
  );
  const abstractLines: string[] = [];
  for (
    let index = abstractHeadingIndex + 1;
    abstractHeadingIndex >= 0 &&
    index < lines.length &&
    !/^#{1,3}\s/.test(lines[index]);
    index += 1
  ) {
    abstractLines.push(lines[index]);
  }
  const abstractText = abstractLines.join(' ');
  const wordCount =
    abstractText.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  if (
    wordCount < 150 ||
    wordCount > 250 ||
    !['purpose:', 'method:', 'results:', 'conclusions:'].every((label) =>
      abstractText.toLowerCase().includes(label),
    )
  ) {
    throw new Error(
      'The term-paper abstract must contain Purpose, Method, Results, and Conclusions and be 150–250 words. Generate it again.',
    );
  }
}
