import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

const NEPAL_TERMS = ['nepal', 'nepali', 'kathmandu', 'himalaya'];
const ASIA_TERMS = [
  'asia',
  'asian',
  'india',
  'china',
  'bangladesh',
  'pakistan',
  'sri lanka',
  'bhutan',
  'south asia',
  'southeast asia',
  'gulf',
  'malaysia',
  'philippines',
];

function classifyTier(source: {
  title: string;
  abstract: string | null;
}): 'Tier 3: Nepal' | 'Tier 2: Asia' | 'Tier 1: Worldwide' {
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
    const kept = await this.prisma.source.findMany({
      where: { projectId, isFinalKept: true },
    });

    if (kept.length === 0) {
      throw new BadRequestException(
        'No sources finalized — run filter + triage first',
      );
    }

    const tiers: Record<string, typeof kept> = {
      'Tier 1: Worldwide': [],
      'Tier 2: Asia': [],
      'Tier 3: Nepal': [],
    };
    for (const s of kept) tiers[classifyTier(s)].push(s);

    const sourceListText = (list: typeof kept) =>
      list
        .map(
          (s) =>
            `- "${s.title}" (${s.authors ?? 'unknown authors'}, ${s.year ?? 'n.d.'}) [DOI: ${s.doi ?? 'n/a'}] — ${s.abstract?.slice(0, 1200) ?? 'no abstract'}`,
        )
        .join('\n');

    const prompt = `Draft a professional, evidence-bound research paper about: "${project.topic}".
This is a literature-based paper draft, not an original empirical study. Use ONLY the supplied sources and do not invent findings, data, methods, citations, author details, or publication information. Clearly distinguish what the cited papers report from synthesis or inference. Cite claims inline using supplied author surname(s) and year, e.g. (Smith, 2022). If authors or year are missing, cite a shortened title and mark the year n.d. Do not claim full-text analysis when only abstracts are supplied.

Use these sections in order: ## Abstract, ## Keywords, ## 1. Introduction, ## 2. Review Scope and Method, ## 3. Literature Review, ## 4. Discussion, ## 5. Research Gap, ## 6. Conclusion, ## Literature Matrix. The abstract should be 150–250 words. The method must describe only the supplied-source workflow; do not imply a systematic review or database search beyond its records.
Organize the literature review by the geographic tiers below, omitting empty tiers. Synthesize findings, differences, and limitations grounded in the supplied metadata and abstracts. Do not infer geographic relevance solely from author affiliation. State when evidence is sparse or abstract-only.

TIER 1 (WORLDWIDE) SOURCES:
${sourceListText(tiers['Tier 1: Worldwide']) || 'None found'}

TIER 2 (ASIA) SOURCES:
${sourceListText(tiers['Tier 2: Asia']) || 'None found'}

TIER 3 (NEPAL) SOURCES:
${sourceListText(tiers['Tier 3: Nepal']) || 'None found'}

Do not create a bibliography; the application will add one from verified source metadata.

After the tier sections and Research Gap, add one more section titled "## Literature Matrix" containing
a markdown table with these exact columns: | S.N. | Title & Author (Year) | Summary | Main Point | Link to Research Gap |
Include ONE ROW PER SOURCE listed above (all tiers combined), using only the sources given — do not invent entries.
Keep each Summary and Main Point to 1-2 sentences. The "Link to Research Gap" column should briefly state what this
specific source does NOT cover relative to the research topic. Do not include fabricated numerical results.`;

    const estimatedTokens = Math.ceil(prompt.length / 4) + 1200;
    await this.cost.checkBudget(userId, estimatedTokens);
    const userRecord = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    const result = await this.llm.complete(
      prompt,
      userRecord?.openRouterApiKey,
      userRecord?.preferredModel,
    );
    if (result.text.startsWith('[DEV MODE STUB RESPONSE]')) {
      throw new BadRequestException(
        'Connect an OpenRouter API key in Settings to generate a research paper.',
      );
    }
    const actualCost = await this.cost.recordUsage(
      userId,
      result.estimatedTokens,
    );

    const auditLogs = await this.prisma.auditLog.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
    });
    const auditTable = auditLogs
      .map(
        (a) =>
          `| ${a.stage} | ${a.totalBefore ?? '-'} | ${a.totalAfter ?? '-'} | ${a.reason ?? '-'} |`,
      )
      .join('\n');

    const disclaimer =
      `> ⚠ **AI-generated draft** — critical review and citation verification by the researcher ` +
      `is required before academic submission. This is not a plagiarism/originality certification tool; ` +
      `relevancy scoring uses an internal text-similarity check, not formal semantic search. ` +
      `Sources without confirmed open-access status were analyzed at abstract level only.`;

    const verifiedReferences = kept
      .map((source, index) => {
        const doi = source.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
        return `${index + 1}. ${source.authors ?? 'Unknown author'} (${source.year ?? 'n.d.'}). *${source.title}*.${source.journal ? ` ${source.journal}.` : ''}${doi ? ` [DOI](https://doi.org/${doi})` : ''}`;
      })
      .join('\n');

    const fullMarkdown = `${disclaimer}

# Research Paper Draft: ${project.topic}

${result.text}

## References

${verifiedReferences}

---

## Audit Trail

| Stage | Before | After | Reason |
|---|---|---|---|
${auditTable}

`;

    let version: Awaited<
      ReturnType<typeof this.prisma.reportVersion.create>
    > | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const latestVersion = await this.prisma.reportVersion.aggregate({
        where: { projectId },
        _max: { version: true },
      });
      try {
        version = await this.prisma.reportVersion.create({
          data: {
            projectId,
            version: (latestVersion._max.version ?? 0) + 1,
            contentMarkdown: fullMarkdown,
            estimatedTokenCost: actualCost,
          },
        });
        break;
      } catch (error) {
        const isUniqueConflict = isPrismaUniqueConflict(error);
        if (attempt === 1 || !isUniqueConflict) throw error;
      }
    }
    if (!version) throw new Error('Unable to create a report version.');

    await this.prisma.project.update({
      where: { id: projectId },
      data: { status: 'REPORT_READY' },
    });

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
    return this.prisma.reportVersion.findMany({
      where: { projectId },
      orderBy: { version: 'desc' },
    });
  }

  async getVersion(userId: string, projectId: string, version: number) {
    await this.getOwnedProject(userId, projectId);
    const report = await this.prisma.reportVersion.findFirst({
      where: { projectId, version },
    });
    if (!report) throw new NotFoundException('Report version not found');
    return report;
  }
}

function isPrismaUniqueConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return (error as Record<string, unknown>).code === 'P2002';
}
