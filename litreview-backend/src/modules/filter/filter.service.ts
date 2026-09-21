import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { cosineSimilarity } from '../../common/utils/text-similarity';

@Injectable()
export class FilterService {
  constructor(private prisma: PrismaService) {}

  private async getOwnedProject(userId: string, projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.isDeleted) throw new NotFoundException('Project not found');
    if (project.userId !== userId) throw new ForbiddenException('Not your project');
    return project;
  }

  async runFilters(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    let sources = await this.prisma.source.findMany({ where: { projectId } });
    const totalRaw = sources.length;

    if (totalRaw === 0) {
      throw new BadRequestException('No sources found — run search/fetch first');
    }

    // --- Stage 1: Dedup by DOI ---
    const seenDoi = new Set<string>();
    const beforeDedup = sources.length;
    const dedupIds: string[] = [];
    sources = sources.filter((s) => {
      if (!s.doi) return true; // keep sources without DOI, can't dedup them
      if (seenDoi.has(s.doi)) {
        dedupIds.push(s.id);
        return false;
      }
      seenDoi.add(s.doi);
      return true;
    });
    if (dedupIds.length > 0) {
      await this.prisma.source.deleteMany({ where: { id: { in: dedupIds } } });
    }
    await this.prisma.auditLog.create({
      data: {
        projectId,
        stage: 'DEDUP',
        totalBefore: beforeDedup,
        totalAfter: sources.length,
        reason: 'Removed duplicate DOI entries',
      },
    });

    // --- Stage 2: Year range filter ---
    const beforeYear = sources.length;
    if (project.yearFrom || project.yearTo) {
      const yearRemoveIds: string[] = [];
      sources = sources.filter((s) => {
        if (!s.year) return true; // keep unknown-year sources, don't penalize missing metadata
        const tooOld = project.yearFrom && s.year < project.yearFrom;
        const tooNew = project.yearTo && s.year > project.yearTo;
        if (tooOld || tooNew) {
          yearRemoveIds.push(s.id);
          return false;
        }
        return true;
      });
      if (yearRemoveIds.length > 0) {
        await this.prisma.source.deleteMany({ where: { id: { in: yearRemoveIds } } });
      }
      await this.prisma.auditLog.create({
        data: {
          projectId,
          stage: 'YEAR_FILTER',
          totalBefore: beforeYear,
          totalAfter: sources.length,
          reason: `outside year range ${project.yearFrom ?? 'any'}-${project.yearTo ?? 'any'}`,
        },
      });
    }

    // --- Stage 3: Relevancy scoring (local text-similarity, see Gap Fix #2) ---
    const topicText = project.topic;
    const scored = sources.map((s) => {
      const combined = `${s.title} ${s.abstract ?? ''}`;
      const score = cosineSimilarity(topicText, combined);
      return { ...s, relevancyScore: score };
    });

    for (const s of scored) {
      await this.prisma.source.update({ where: { id: s.id }, data: { relevancyScore: s.relevancyScore } });
    }

    const beforeRelevancy = scored.length;
    const RELEVANCY_THRESHOLD = 0.05; // adjustable — deliberately low since local TF-similarity scores run lower than true embeddings
    const relevant = scored.filter((s) => s.relevancyScore >= RELEVANCY_THRESHOLD);
    await this.prisma.auditLog.create({
      data: {
        projectId,
        stage: 'RELEVANCY',
        totalBefore: beforeRelevancy,
        totalAfter: relevant.length,
        reason: `Below adjustable relevancy threshold (${RELEVANCY_THRESHOLD})`,
      },
    });

    // --- Stage 4: Top-N by literatureCount ---
    relevant.sort((a, b) => b.relevancyScore - a.relevancyScore);
    const topN = relevant.slice(0, project.literatureCount);
    const topIds = new Set(topN.map((s) => s.id));

    await this.prisma.source.updateMany({
      where: { projectId },
      data: { isFinalKept: false },
    });
    if (topIds.size > 0) {
      await this.prisma.source.updateMany({
        where: { id: { in: Array.from(topIds) } },
        data: { isFinalKept: true },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        projectId,
        stage: 'USER_LIMIT',
        totalBefore: relevant.length,
        totalAfter: topN.length,
        reason: `Top ${project.literatureCount} by relevancy score`,
      },
    });

    await this.prisma.project.update({ where: { id: projectId }, data: { status: 'FILTERED' } });

    return {
      totalRawFetched: totalRaw,
      afterDedup: beforeYear,
      afterYearFilter: sources.length,
      afterRelevancy: relevant.length,
      finalKept: topN.length,
    };
  }

  async getTriageList(userId: string, projectId: string) {
    await this.getOwnedProject(userId, projectId);
    return this.prisma.source.findMany({
      where: { projectId },
      orderBy: { relevancyScore: 'desc' },
    });
  }

  async updateTriage(userId: string, projectId: string, sourceId: string, isFinalKept: boolean) {
    const project = await this.getOwnedProject(userId, projectId);
    const source = await this.prisma.source.findUnique({ where: { id: sourceId } });
    if (!source || source.projectId !== project.id) throw new NotFoundException('Source not found');

    return this.prisma.source.update({ where: { id: sourceId }, data: { isFinalKept } });
  }
}
