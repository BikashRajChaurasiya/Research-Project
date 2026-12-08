import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcademicDocumentType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';
import {
  protectThesisWithoutData,
  resolveCitations,
  type CitedSource,
  validateTermPaperStructure,
} from './academic-document.utils';

const MAX_SOURCES = 60;

@Injectable()
export class AcademicDocumentsService {
  constructor(
    private prisma: PrismaService,
    private llm: LlmService,
    private cost: CostService,
  ) {}

  private async getOwnedProject(userId: string, projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    if (!project || project.isDeleted)
      throw new NotFoundException('Project not found');
    if (project.userId !== userId)
      throw new ForbiddenException('Not your project');
    return project;
  }

  async generate(
    userId: string,
    projectId: string,
    type: AcademicDocumentType,
  ) {
    const project = await this.getOwnedProject(userId, projectId);
    const records = await this.prisma.source.findMany({
      where: { projectId, isFinalKept: true },
      orderBy: [{ relevancyScore: 'desc' }, { year: 'desc' }],
      take: MAX_SOURCES,
    });
    if (!records.length) {
      throw new BadRequestException(
        'Keep at least one verified source in the literature review before generating an academic document.',
      );
    }

    const sources: CitedSource[] = records.map((source, index) => ({
      marker: `S${index + 1}`,
      title: source.title,
      authors: source.authors,
      year: source.year,
      journal: source.journal,
      doi: source.doi,
      abstract: source.abstract,
      origin: source.origin,
    }));
    const audit = await this.prisma.auditLog.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
    });
    const prompt = this.buildPrompt(type, project, sources, audit);
    const outputTokens = type === AcademicDocumentType.THESIS ? 12_000 : 10_000;
    await this.cost.checkBudget(
      userId,
      Math.ceil(prompt.length / 4) + outputTokens,
    );
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const result = await this.llm.complete(
      prompt,
      user?.openRouterApiKey,
      user?.preferredModel,
      outputTokens,
    );
    if (result.text.startsWith('[DEV MODE STUB RESPONSE]')) {
      throw new BadRequestException(
        'Connect an OpenRouter API key in Settings to generate this document.',
      );
    }

    let draftText = result.text;
    if (type === AcademicDocumentType.THESIS) {
      try {
        draftText = protectThesisWithoutData(draftText);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error
            ? error.message
            : 'The thesis draft did not include the required chapter structure.',
        );
      }
    } else {
      try {
        validateTermPaperStructure(draftText);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error
            ? error.message
            : 'The term-paper draft did not include the required structure.',
        );
      }
    }

    let resolved: ReturnType<typeof resolveCitations>;
    try {
      resolved = resolveCitations(draftText, sources);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'The draft citations could not be verified against this project’s sources.',
      );
    }
    const citedReferences = resolved.references
      .map((reference) => `- ${reference}`)
      .join('\n');
    const heading =
      type === AcademicDocumentType.TERM_PAPER
        ? 'Term Paper Draft'
        : 'Thesis Draft';
    const disclaimer =
      '> **AI-assisted working draft.** Verify each cited source and complete all bracketed fields before academic use. This draft uses only the project’s kept source records. It does not certify originality or research quality.';
    const contentMarkdown = `${disclaimer}\n\n# ${heading}: ${project.topic}\n\n${resolved.content.trim()}\n\n## References\n\n${citedReferences}\n`;
    const actualCost = await this.cost.recordUsage(
      userId,
      result.estimatedTokens,
    );
    const version = await this.createVersion(
      projectId,
      type,
      contentMarkdown,
      actualCost,
    );
    return version;
  }

  private buildPrompt(
    type: AcademicDocumentType,
    project: {
      topic: string;
      author: string | null;
      department: string | null;
      university: string | null;
      yearFrom: number | null;
      yearTo: number | null;
    },
    sources: CitedSource[],
    audit: {
      stage: string;
      totalBefore: number | null;
      totalAfter: number | null;
      reason: string | null;
    }[],
  ): string {
    const sourceText = sources
      .map(
        (source) =>
          `[${source.marker}] Title: ${source.title}\nAuthors as stored: ${source.authors ?? 'not supplied'}\nYear: ${source.year ?? 'not supplied'}\nJournal: ${source.journal ?? 'not supplied'}\nDOI: ${source.doi ?? 'not supplied'}\nAbstract: ${source.abstract?.slice(0, 900) ?? 'not supplied'}`,
      )
      .join('\n\n');
    const auditText = audit.length
      ? audit
          .map(
            (row) =>
              `${row.stage}: ${row.totalBefore ?? 'n/a'} to ${row.totalAfter ?? 'n/a'}; ${row.reason ?? 'no reason recorded'}`,
          )
          .join('\n')
      : 'No search/filter audit information is available.';
    const shared = `You are drafting an academic document in clear formal English, APA 7 style, on the topic: "${project.topic}".

Academic integrity rules:
- Treat the source records below as the complete evidence available. Do not add outside sources, references, quotations, findings, sample sizes, statistics, fieldwork, or publication details.
- Cite every source-based factual claim with one or more exact source markers such as [S1]. Use markers only for records that support the claim. Do not write author-year citations or a reference list; the application will resolve markers to APA 7 citations and references.
- Never invent a reference. If metadata or evidence is missing, name it in a clearly labeled "Information still needed" subsection.
- Distinguish reported evidence, synthesis, and proposed research. Never present planned work as completed.
- Do not state that a systematic search was conducted. The only available workflow is the project’s source records and audit log shown below.
- Do not copy from sample papers. Use the project topic and supplied research records only.

Project context:
Topic: ${project.topic}
Student/author: ${project.author ?? '[STUDENT NAME NOT PROVIDED]'}
Department: ${project.department ?? '[DEPARTMENT NOT PROVIDED]'}
University: ${project.university ?? '[UNIVERSITY NOT PROVIDED]'}
Project year filter: ${project.yearFrom ?? 'not specified'}–${project.yearTo ?? 'not specified'}
Source workflow audit:\n${auditText}

Kept source records (${sources.length}, selected from the up-to-60 highest-ranked kept records; source materials may contain abstracts only):\n${sourceText}
`;

    if (type === AcademicDocumentType.TERM_PAPER) {
      return `${shared}
Write a complete, non-empirical critical review term paper. Aim for a coherent, substantial paper (about 3,000–4,000 words if the available material supports it), not padding. Use this order and Markdown headings:
1. Title page details (use only known project context; leave placeholders for missing course, instructor, roll number, and submission date)
2. Abstract: after the exact heading "## Abstract", write one paragraph of 150–250 words containing all four literal labels "Purpose:", "Method:", "Results:", and "Conclusions:". Do not put another heading or list between the abstract heading and this paragraph. Results describes the thematic literature synthesis, not new data.
3. Keywords
4. Introduction (background, rationale, objectives, research questions)
5. Method (describe only the supplied-source narrative review; report its scope and limits accurately)
6. Results / Thematic Literature Review (synthesize and compare themes; report disagreements and limits)
7. Discussion (relate the evidence to the topic, implications, limitations)
8. Research Gap (state only gaps supported by the supplied sources and identify what evidence is still missing)
9. Conclusion and recommendations
10. Acknowledgments (use a short placeholder; do not invent people or support)
11. Data Availability Statement (state that no original dataset was collected)
12. Information still needed (list unprovided institutional/course details or sources needed)
No original data were collected. Do not claim that the source list is exhaustive. Keep the final document within the supplied guideline’s suggested 40-page ceiling where feasible. Use these exact headings for required sections: "## Research Gap", "## Acknowledgments", "## Data Availability Statement", and "## Information still needed".
`;
    }

    return `${shared}
Write a comprehensive thesis draft with front matter and five chapters. Aim for a detailed, internally consistent manuscript, using the available source evidence without padding. Use Markdown headings and this order:
Title page (placeholder fields for missing programme, course, student ID, supervisor, and date); declaration placeholder; acknowledgements placeholder; abstract (150–250 words, clearly labeled proposal-stage draft); keywords; table of contents as a list of chapter headings; Chapter 1 Introduction (background, problem, objectives, questions, significance, scope/limitations); Chapter 2 Thematic Literature Review and conceptual framework; Chapter 3 Methodology (clearly label unconfirmed design/site/sample/instruments/analysis/ethics details as proposed or missing); Chapter 4 Results/Findings; Chapter 5 Discussion, Conclusion, and Recommendations; references are added by the application; appendices list with required items.

Critical rule for Chapters 4–5: the project has no participant data, fieldwork, or results. Do not fabricate any. Mark Chapter 4 "PENDING: no approved study data provided" and state exactly what records are required to complete it. Chapter 5 must not claim empirical conclusions; provide a clearly labeled provisional interpretation of literature only and list what must be revisited after results. Add a prominent "Thesis completion status and information still needed" section listing site, approved protocol/ethics status, operational definition of left-behind, sample, actual data, analysis, and institution-specific format. Do not imply ethics approval. Keep questions, objectives, literature themes, methods, and provisional recommendations aligned.
`;
  }

  private async createVersion(
    projectId: string,
    type: AcademicDocumentType,
    contentMarkdown: string,
    estimatedTokenCost: number,
  ) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const latest = await this.prisma.academicDocument.aggregate({
        where: { projectId, type },
        _max: { version: true },
      });
      try {
        return await this.prisma.academicDocument.create({
          data: {
            projectId,
            type,
            version: (latest._max.version ?? 0) + 1,
            contentMarkdown,
            estimatedTokenCost,
          },
        });
      } catch (error) {
        if (
          attempt === 1 ||
          typeof error !== 'object' ||
          error === null ||
          (error as Record<string, unknown>).code !== 'P2002'
        ) {
          throw error;
        }
      }
    }
    throw new Error('Unable to create an academic document version.');
  }

  async getLatest(
    userId: string,
    projectId: string,
    type: AcademicDocumentType,
  ) {
    await this.getOwnedProject(userId, projectId);
    const document = await this.prisma.academicDocument.findFirst({
      where: { projectId, type },
      orderBy: { version: 'desc' },
    });
    if (!document) throw new NotFoundException('No document generated yet');
    return document;
  }

  async listVersions(
    userId: string,
    projectId: string,
    type: AcademicDocumentType,
  ) {
    await this.getOwnedProject(userId, projectId);
    return this.prisma.academicDocument.findMany({
      where: { projectId, type },
      orderBy: { version: 'desc' },
    });
  }

  async getVersion(
    userId: string,
    projectId: string,
    type: AcademicDocumentType,
    version: number,
  ) {
    await this.getOwnedProject(userId, projectId);
    const document = await this.prisma.academicDocument.findUnique({
      where: { projectId_type_version: { projectId, type, version } },
    });
    if (!document) throw new NotFoundException('Document version not found');
    return document;
  }
}

export function parseAcademicDocumentType(value: string): AcademicDocumentType {
  if (value === AcademicDocumentType.TERM_PAPER) return value;
  if (value === AcademicDocumentType.THESIS) return value;
  throw new BadRequestException('Document type must be TERM_PAPER or THESIS');
}
