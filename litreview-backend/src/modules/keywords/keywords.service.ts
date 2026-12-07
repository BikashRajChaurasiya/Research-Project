import {
  BadGatewayException,
  BadRequestException,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

@Injectable()
export class KeywordsService {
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

  async generate(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    const userRecord = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    const prompt = `Generate 15-20 academic search keywords for the research topic: "${project.topic}".
Categorize them into exactly these groups: "Core Concepts", "Geography", "Technology", "Demographics".
Return ONLY valid JSON in this exact shape, no other text:
{"Core Concepts": ["...", "..."], "Geography": ["...", "..."], "Technology": ["...", "..."], "Demographics": ["...", "..."]}`;

    await this.cost.checkBudget(userId, 500); // rough pre-check
    const result = await this.llm.complete(
      prompt,
      userRecord?.openRouterApiKey,
      userRecord?.preferredModel,
    );
    await this.cost.recordUsage(userId, result.estimatedTokens);

    let keywords: Record<string, string[]>;
    try {
      const cleaned = result.text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned) as unknown as Record<string, unknown>;
      const groups = [
        'Core Concepts',
        'Geography',
        'Technology',
        'Demographics',
      ];
      if (
        !parsed ||
        groups.some(
          (group) =>
            !Array.isArray(parsed[group]) ||
            (parsed[group] as unknown[]).some(
              (item) => typeof item !== 'string',
            ),
        )
      ) {
        throw new Error('Unexpected keyword structure');
      }
      keywords = Object.fromEntries(
        groups.map((group) => [
          group,
          [
            ...new Set(
              (parsed[group] as string[])
                .map((term) => term.trim())
                .filter(Boolean),
            ),
          ].slice(0, 20),
        ]),
      );
      if (Object.values(keywords).every((terms) => terms.length === 0)) {
        throw new Error('Model returned no search terms');
      }
    } catch {
      throw new BadGatewayException(
        'The AI provider returned invalid keyword data. Please retry or choose another model.',
      );
    }

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        keywordsJson: JSON.stringify(keywords),
        status: 'KEYWORDS_READY',
      },
    });

    return { keywords };
  }

  async getKeywords(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    let keywords: unknown = null;
    if (project.keywordsJson) {
      try {
        keywords = JSON.parse(project.keywordsJson) as unknown;
      } catch {
        throw new InternalServerErrorException(
          'Stored project keywords are invalid. Regenerate the keywords to repair this project.',
        );
      }
    }
    return {
      keywords,
    };
  }

  async updateKeywords(
    userId: string,
    projectId: string,
    keywords: Record<string, string[]>,
  ) {
    await this.getOwnedProject(userId, projectId);
    const groups = ['Core Concepts', 'Geography', 'Technology', 'Demographics'];
    if (!keywords || typeof keywords !== 'object' || Array.isArray(keywords)) {
      throw new BadRequestException(
        'Keywords must be an object of category arrays.',
      );
    }
    for (const group of groups) {
      const terms = keywords[group];
      if (
        !Array.isArray(terms) ||
        terms.length > 30 ||
        terms.some(
          (term) =>
            typeof term !== 'string' || !term.trim() || term.length > 100,
        )
      ) {
        throw new BadRequestException(
          `Category "${group}" must contain up to 30 non-empty terms (100 characters max).`,
        );
      }
    }
    const normalized = Object.fromEntries(
      groups.map((group) => [
        group,
        [...new Set(keywords[group].map((term) => term.trim()))],
      ]),
    );
    await this.prisma.project.update({
      where: { id: projectId },
      data: { keywordsJson: JSON.stringify(normalized) },
    });
    return { keywords: normalized };
  }
}
