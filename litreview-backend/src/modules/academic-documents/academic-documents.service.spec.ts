/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
import { AcademicDocumentType } from '@prisma/client';
import { AcademicDocumentsService } from './academic-documents.service';

describe('AcademicDocumentsService', () => {
  const project = {
    id: 'project-1',
    userId: 'user-1',
    isDeleted: false,
    topic: 'AI assisted care in Nepal',
    author: null,
    department: null,
    university: null,
    yearFrom: 2019,
    yearTo: 2026,
  };
  const keptSource = {
    id: 'source-1',
    projectId: project.id,
    isFinalKept: true,
    title: 'AI and older adults',
    authors: 'Kang Wang',
    year: 2024,
    journal: 'Journal of Ageing Research',
    doi: '10.1000/example',
    abstract: 'A verified abstract.',
    origin: 'AUTO_SEARCH',
    relevancyScore: 0.9,
  };
  let prisma: any;
  let llm: any;
  let cost: any;
  let service: AcademicDocumentsService;

  beforeEach(() => {
    prisma = {
      project: { findUnique: jest.fn().mockResolvedValue(project) },
      source: { findMany: jest.fn().mockResolvedValue([keptSource]) },
      auditLog: { findMany: jest.fn().mockResolvedValue([]) },
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ preferredModel: 'test-model' }),
      },
      academicDocument: {
        aggregate: jest.fn().mockResolvedValue({ _max: { version: null } }),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'doc-1', ...data, createdAt: new Date() }),
          ),
      },
    };
    llm = {
      complete: jest.fn().mockResolvedValue({
        text: '## 1. Introduction\nEvidence supports this claim [S1].',
        estimatedTokens: 850,
      }),
    };
    cost = {
      checkBudget: jest.fn().mockResolvedValue(0.01),
      recordUsage: jest.fn().mockResolvedValue(0.0004),
    };
    service = new AcademicDocumentsService(prisma, llm, cost);
  });

  it('generates a saved term-paper version with citations resolved from kept sources', async () => {
    llm.complete.mockResolvedValue({
      text: [
        '# Title page details',
        '## Abstract',
        `Purpose: ${Array(150).fill('review').join(' ')}. Method: narrative review. Results: evidence [S1]. Conclusions: further study is needed.`,
        '## Keywords',
        '## Introduction',
        '## Method',
        '## Results / Thematic Literature Review',
        'Evidence supports this claim [S1].',
        '## Discussion',
        '## Research Gap',
        '## Conclusion',
        '## Acknowledgments',
        '## Data Availability Statement',
        '## Information still needed',
      ].join('\n'),
      estimatedTokens: 850,
    });
    const result = await service.generate(
      'user-1',
      project.id,
      AcademicDocumentType.TERM_PAPER,
    );
    expect(result.version).toBe(1);
    expect(result.contentMarkdown).toContain('(Wang, 2024)');
    expect(result.contentMarkdown).toContain(
      'Wang, K. (2024). AI and older adults.',
    );
    expect(result.contentMarkdown).not.toContain('[S1]');
    expect(prisma.academicDocument.create).toHaveBeenCalledTimes(1);
    expect(cost.checkBudget).toHaveBeenCalledTimes(1);
  });

  it('requires at least one kept source', async () => {
    prisma.source.findMany.mockResolvedValue([]);
    await expect(
      service.generate('user-1', project.id, AcademicDocumentType.THESIS),
    ).rejects.toThrow('Keep at least one verified source');
    expect(llm.complete).not.toHaveBeenCalled();
  });

  it('refuses citations that do not map to project source records', async () => {
    llm.complete.mockResolvedValue({
      text: [
        '## Abstract',
        `Purpose: ${Array(150).fill('review').join(' ')}. Method: narrative review. Results: synthesis. Conclusions: more study is needed.`,
        '## Introduction',
        '## Method',
        '## Results / Thematic Literature Review',
        'Unsupported statement [S9].',
        '## Discussion',
        '## Research Gap',
        '## Conclusion',
        '## Acknowledgments',
        '## Data Availability Statement',
        '## Information still needed',
      ].join('\n'),
      estimatedTokens: 500,
    });
    await expect(
      service.generate('user-1', project.id, AcademicDocumentType.TERM_PAPER),
    ).rejects.toThrow('unknown source marker: S9');
    expect(prisma.academicDocument.create).not.toHaveBeenCalled();
  });

  it('replaces generated thesis findings with pending sections when no study data exist', async () => {
    llm.complete.mockResolvedValue({
      text: [
        '## Chapter 1: Introduction',
        '## Chapter 2: Literature Review',
        'Prior evidence is reported [S1].',
        '## Chapter 3: Methodology',
        'The study is proposed.',
        '## Chapter 4: Results and Findings',
        'We interviewed 100 participants and found a benefit.',
        '## Chapter 5: Discussion',
        'The intervention worked.',
      ].join('\n'),
      estimatedTokens: 2500,
    });
    const result = await service.generate(
      'user-1',
      project.id,
      AcademicDocumentType.THESIS,
    );
    expect(result.contentMarkdown).toContain(
      'PENDING: No approved study dataset',
    );
    expect(result.contentMarkdown).toContain(
      'Complete this chapter after Chapter 4',
    );
    expect(result.contentMarkdown).not.toContain(
      'interviewed 100 participants',
    );
    expect(result.contentMarkdown).not.toContain('The intervention worked');
  });

  it('enforces project ownership before reading sources', async () => {
    prisma.project.findUnique.mockResolvedValue({
      ...project,
      userId: 'other-user',
    });
    await expect(
      service.generate('user-1', project.id, AcademicDocumentType.TERM_PAPER),
    ).rejects.toThrow('Not your project');
    expect(prisma.source.findMany).not.toHaveBeenCalled();
  });
});
