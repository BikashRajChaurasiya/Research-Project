import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

@Injectable()
export class SourcesService {
  constructor(
    private prisma: PrismaService,
    private llm: LlmService,
    private cost: CostService,
  ) {}

  private async getOwnedProject(userId: string, projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.isDeleted) throw new NotFoundException('Project not found');
    if (project.userId !== userId) throw new ForbiddenException('Not your project');
    return project;
  }

  // Option A: structured list, no AI needed
  async importStructured(
    userId: string,
    projectId: string,
    items: { title: string; authors?: string; year?: number; doi?: string; abstract?: string }[],
  ) {
    await this.getOwnedProject(userId, projectId);
    const created = await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.source.create({
          data: {
            projectId,
            title: item.title,
            authors: item.authors ?? null,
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
    const userRecord = await this.prisma.user.findUnique({ where: { id: userId } });

    const prompt = `Extract academic sources from this pasted text (a literature review matrix or reference list).
Return ONLY a valid JSON array, no other text, in this exact shape:
[{"title": "...", "authors": "...", "year": 2020, "abstract": "..."}]
Use the "Main Point" or "Summary" column content as the abstract field if present. Extract every distinct source you find.

TEXT:
${rawText}`;

    await this.cost.checkBudget(userId, Math.ceil(prompt.length / 4) + 1000);
    const result = await this.llm.complete(prompt, userRecord?.openRouterApiKey, userRecord?.preferredModel);
    await this.cost.recordUsage(userId, result.estimatedTokens);

    let items: any[] = [];
    try {
      const cleaned = result.text.replace(/```json|```/g, '').trim();
      items = JSON.parse(cleaned);
    } catch {
      throw new Error('Could not parse sources from text — try Option A (structured JSON) instead');
    }

    return this.importStructured(userId, projectId, items);
  }
}