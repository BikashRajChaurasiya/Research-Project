import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

const NEPAL_TERMS = ['nepal', 'nepali', 'kathmandu', 'himalaya'];
const ASIA_TERMS = [
  'asia', 'asian', 'india', 'china', 'bangladesh', 'pakistan', 'sri lanka',
  'bhutan', 'south asia', 'southeast asia', 'gulf', 'malaysia', 'philippines',
];

function classifyTier(source: { title: string; abstract: string | null }): 'Tier 3: Nepal' | 'Tier 2: Asia' | 'Tier 1: Worldwide' {
  const text = `${source.title} ${source.abstract ?? ''}`.toLowerCase();
  if (NEPAL_TERMS.some((t) => text.includes(t))) return 'Tier 3: Nepal';
  if (ASIA_TERMS.some((t) => text.includes(t))) return 'Tier 2: Asia';
  return 'Tier 1: Worldwide';
}

@Injectable()
export class ReportService {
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
    const kept = await this.prisma.source.findMany({ where: { projectId, isFinalKept: true } });

    if (kept.length === 0) {
      throw new BadRequestException('No sources finalized — run filter + triage first');
    }

    const tiers: Record<string, typeof kept> = {
      'Tier 1: Worldwide': [],
      'Tier 2: Asia': [],
      'Tier 3: Nepal': [],
    };
    for (const s of kept) tiers[classifyTier(s)].push(s);

    const sourceListText = (list: typeof kept) =>
      list
        .map((s) => `- "${s.title}" (${s.authors ?? 'unknown authors'}, ${s.year ?? 'n.d.'}) [DOI: ${s.doi ?? 'n/a'}] — ${s.abstract?.slice(0, 200) ?? 'no abstract'}`)
        .join('\n');

    const prompt = `Write an academic literature review section for the topic: "${project.topic}".
Organize into three tiers using ONLY the sources listed below (cite by title and DOI, do not invent sources).

TIER 1 (WORLDWIDE) SOURCES:
${sourceListText(tiers['Tier 1: Worldwide']) || 'None found'}

TIER 2 (ASIA) SOURCES:
${sourceListText(tiers['Tier 2: Asia']) || 'None found'}

TIER 3 (NEPAL) SOURCES:
${sourceListText(tiers['Tier 3: Nepal']) || 'None found'}

For each tier, write 1-2 paragraphs synthesizing the findings. End with a short "Research Gap" paragraph
based on which tiers are thin. Use Markdown with ## headers per tier and a final ## Research Gap section.

After the tier sections and Research Gap, add one more section titled "## Literature Matrix" containing
a markdown table with these exact columns: | S.N. | Title & Author (Year) | Summary | Main Point | Link to Research Gap |
Include ONE ROW PER SOURCE listed above (all tiers combined), using only the sources given — do not invent entries.
Keep each Summary and Main Point to 1-2 sentences. The "Link to Research Gap" column should briefly state what this
specific source does NOT cover relative to the research topic.`;

    const estimatedTokens = Math.ceil(prompt.length / 4) + 1200;
    await this.cost.checkBudget(userId, estimatedTokens);
    const userRecord = await this.prisma.user.findUnique({ where: { id: userId } });
    const result = await this.llm.complete(prompt, userRecord?.openRouterApiKey, userRecord?.preferredModel);
    const actualCost = await this.cost.recordUsage(userId, result.estimatedTokens);

    const auditLogs = await this.prisma.auditLog.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } });
    const auditTable = auditLogs
      .map((a) => `| ${a.stage} | ${a.totalBefore ?? '-'} | ${a.totalAfter ?? '-'} | ${a.reason ?? '-'} |`)
      .join('\n');

    const disclaimer =
      `> ⚠ **AI-generated draft** — critical review and citation verification by the researcher ` +
      `is required before academic submission. This is not a plagiarism/originality certification tool; ` +
      `relevancy scoring uses an internal text-similarity check, not formal semantic search. ` +
      `Sources without confirmed open-access status were analyzed at abstract level only.`;

    const fullMarkdown = `${disclaimer}

# Literature Review: ${project.topic}

${result.text}

---

## Audit Trail

| Stage | Before | After | Reason |
|---|---|---|---|
${auditTable}

## Cost

Estimated cost for this report generation: $${actualCost.toFixed(4)}
`;

    const existingCount = await this.prisma.reportVersion.count({ where: { projectId } });
    const version = await this.prisma.reportVersion.create({
      data: {
        projectId,
        version: existingCount + 1,
        contentMarkdown: fullMarkdown,
        estimatedTokenCost: actualCost,
      },
    });

    await this.prisma.project.update({ where: { id: projectId }, data: { status: 'REPORT_READY' } });

    return version;
  }

  async getLatest(userId: string, projectId: string) {
    await this.getOwnedProject(userId, projectId);
    const latest = await this.prisma.reportVersion.findFirst({
      where: { projectId },
      orderBy: { version: 'desc' },
    });
    if (!latest) throw new NotFoundException('No report generated yet');
    return latest;
  }

  async listVersions(userId: string, projectId: string) {
    await this.getOwnedProject(userId, projectId);
    return this.prisma.reportVersion.findMany({ where: { projectId }, orderBy: { version: 'desc' } });
  }
}