import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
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
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.isDeleted) throw new NotFoundException('Project not found');
    if (project.userId !== userId) throw new ForbiddenException('Not your project');
    return project;
  }

  async generate(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    const userRecord = await this.prisma.user.findUnique({ where: { id: userId } });
    const prompt = `Generate 15-20 academic search keywords for the research topic: "${project.topic}".
Categorize them into exactly these groups: "Core Concepts", "Geography", "Technology", "Demographics".
Return ONLY valid JSON in this exact shape, no other text:
{"Core Concepts": ["...", "..."], "Geography": ["...", "..."], "Technology": ["...", "..."], "Demographics": ["...", "..."]}`;

    await this.cost.checkBudget(userId, 500); // rough pre-check
    const result = await this.llm.complete(prompt, userRecord?.openRouterApiKey, userRecord?.preferredModel);
    await this.cost.recordUsage(userId, result.estimatedTokens);

    let keywords: Record<string, string[]>;
    try {
      // strip markdown code fences if the model added them
      const cleaned = result.text.replace(/```json|```/g, '').trim();
      keywords = JSON.parse(cleaned);
    } catch {
      // dev-mode stub or malformed response — fall back to a simple structure
      keywords = {
        'Core Concepts': [project.topic],
        Geography: [],
        Technology: [],
        Demographics: [],
      };
    }

    await this.prisma.project.update({
      where: { id: projectId },
      data: { keywordsJson: JSON.stringify(keywords), status: 'KEYWORDS_READY' },
    });

    return { keywords };
  }

  async getKeywords(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    return { keywords: project.keywordsJson ? JSON.parse(project.keywordsJson) : null };
  }

  async updateKeywords(userId: string, projectId: string, keywords: Record<string, string[]>) {
    await this.getOwnedProject(userId, projectId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { keywordsJson: JSON.stringify(keywords) },
    });
    return { keywords };
  }
}
