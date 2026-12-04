import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

interface SourceInput {
  title: string;
  authors?: string;
  year?: number;
  doi?: string;
  abstract?: string;
}

@Injectable()
export class SourcesService {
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

  // Option A: structured list, no AI needed
  async importStructured(
    userId: string,
    projectId: string,
    items: SourceInput[],
  ) {
    await this.getOwnedProject(userId, projectId);
    if (!Array.isArray(items) || items.length === 0 || items.length > 200) {
      throw new BadRequestException(
        'Provide between 1 and 200 source records.',
      );
    }
    if (
      items.some(
        (item) =>
          !item ||
          typeof item.title !== 'string' ||
          !item.title.trim() ||
          item.title.length > 1000,
      )
    ) {
      throw new BadRequestException(
        'Every source must have a title between 1 and 1000 characters.',
      );
    }
    if (
      items.some(
        (item) =>
          (item.authors !== undefined &&
            (typeof item.authors !== 'string' || item.authors.length > 1000)) ||
          (item.doi !== undefined &&
            (typeof item.doi !== 'string' || item.doi.length > 255)) ||
          (item.abstract !== undefined &&
            (typeof item.abstract !== 'string' ||
              item.abstract.length > 20_000)) ||
          (item.year !== undefined &&
            (!Number.isInteger(item.year) ||
              item.year < 1800 ||
              item.year > new Date().getFullYear() + 2)),
      )
    ) {
      throw new BadRequestException(
        'Source authors, DOI, abstract, or publication year is invalid.',
      );
    }
    const created = await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.source.create({
          data: {
            projectId,
            title: item.title.trim(),
            authors: item.authors?.trim() || null,
            year: item.year ?? null,
            doi: item.doi ?? null,
            abstract: item.abstract ?? null,
            origin: 'MANUAL_IMPORT',
            isFinalKept: true, // manually added sources are trusted by default
          },
        }),
      ),
    );
    return { imported: created.length };
  }

  // Option B: paste raw text (like your matrix), AI parses it into structured entries
  async importFromText(userId: string, projectId: string, rawText: string) {
    await this.getOwnedProject(userId, projectId);
    if (
      typeof rawText !== 'string' ||
      rawText.trim().length < 10 ||
      rawText.length > 100_000
    ) {
      throw new BadRequestException(
        'Paste a reference list between 10 and 100,000 characters.',
      );
    }
    const userRecord = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    const prompt = `Extract academic sources from this pasted text (a literature review matrix or reference list).
Return ONLY a valid JSON array, no other text, in this exact shape:
[{"title": "...", "authors": "...", "year": 2020, "abstract": "..."}]
Use the "Main Point" or "Summary" column content as the abstract field if present. Extract every distinct source you find.

TEXT:
${rawText}`;

    await this.cost.checkBudget(userId, Math.ceil(prompt.length / 4) + 1000);
    const result = await this.llm.complete(
      prompt,
      userRecord?.openRouterApiKey,
      userRecord?.preferredModel,
    );
    await this.cost.recordUsage(userId, result.estimatedTokens);

    let items: unknown;
    try {
      const cleaned = result.text.replace(/```(?:json)?/gi, '').trim();
      items = JSON.parse(cleaned);
    } catch {
      throw new BadRequestException(
        'Could not parse sources from text — try structured source entry instead.',
      );
    }

    if (!Array.isArray(items)) {
      throw new BadRequestException(
        'The extracted source list was not valid. Please edit the text or add sources manually.',
      );
    }

    return this.importStructured(userId, projectId, items as SourceInput[]);
  }
}
