import {
  apaInTextCitation,
  apaReference,
  protectThesisWithoutData,
  resolveCitations,
  validateTermPaperStructure,
  type AcademicSource,
  type CitedSource,
} from './academic-document.utils';

const source = (overrides: Partial<AcademicSource> = {}): AcademicSource => ({
  title: 'AI Support for Older Adults',
  authors: 'Kang Wang',
  year: 2024,
  journal: 'Journal of Ageing Research',
  doi: 'https://doi.org/10.1000/example',
  abstract: 'A verified abstract.',
  origin: 'AUTO_SEARCH',
  ...overrides,
});

describe('APA citation helpers', () => {
  it('formats OpenAlex author metadata as APA author-year citations and references', () => {
    const item = source();
    expect(apaInTextCitation(item)).toBe('(Wang, 2024)');
    expect(apaReference(item)).toBe(
      'Wang, K. (2024). AI Support for Older Adults. *Journal of Ageing Research*. https://doi.org/10.1000/example',
    );
  });

  it('uses et al. in text for three or more authors while listing each author', () => {
    const item = source({ authors: 'Kang Wang, Moojan Ghafurian, Shi Cao' });
    expect(apaInTextCitation(item)).toBe('(Wang et al., 2024)');
    expect(apaReference(item)).toContain('Wang, K., Ghafurian, M., & Cao, S.');
  });

  it('uses a title citation when author and year metadata are absent', () => {
    expect(apaInTextCitation(source({ authors: null, year: null }))).toBe(
      '("AI Support for Older Adults," n.d.)',
    );
  });

  it('resolves only cited source markers and rejects markers outside the project corpus', () => {
    const cited: CitedSource[] = [
      { ...source(), marker: 'S1' },
      { ...source({ title: 'Unused Source' }), marker: 'S2' },
    ];
    const result = resolveCitations('Evidence supports this [S1].', cited);
    expect(result.content).toContain('(Wang, 2024)');
    expect(result.references).toHaveLength(1);
    expect(() => resolveCitations('Unsupported [S9].', cited)).toThrow(
      'unknown source marker: S9',
    );
  });

  it('rejects unreferenced drafts so they cannot be saved without evidence links', () => {
    expect(() =>
      resolveCitations('A draft without citations.', [
        { ...source(), marker: 'S1' },
      ]),
    ).toThrow('did not contain verifiable source markers');
  });

  it('requires the term-paper sections and a correctly structured abstract', () => {
    const abstract = `Purpose: ${Array(150).fill('review').join(' ')}. Method: narrative review. Results: synthesis. Conclusions: further work is needed.`;
    const paper = [
      '## Abstract',
      abstract,
      '## Introduction',
      '## Method',
      '## Results / Thematic Literature Review',
      '## Discussion',
      '## Research Gap',
      '## Conclusion',
      '## Acknowledgments',
      '## Data Availability Statement',
      '## Information still needed',
    ].join('\n');
    expect(() => validateTermPaperStructure(paper)).not.toThrow();
    expect(() => validateTermPaperStructure('## Abstract\nToo short.')).toThrow(
      'missing required sections',
    );
  });

  it('replaces all thesis results and discussion after Chapter 3 with fixed pending text', () => {
    const safe = protectThesisWithoutData(
      [
        '## Chapter 1: Introduction',
        '## Chapter 2: Literature Review',
        '## Chapter 3: Methodology',
        '## Chapter 4: Findings',
        'Invented field finding.',
        '## Chapter 5: Discussion',
        'Invented conclusion.',
      ].join('\n'),
    );
    expect(safe).toContain('PENDING: No approved study dataset');
    expect(safe).not.toContain('Invented field finding');
    expect(safe).not.toContain('Invented conclusion');
  });
});
