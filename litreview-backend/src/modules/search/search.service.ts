import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

interface OpenAlexWork {
  id: string;
  title: string;
  abstract_inverted_index?: Record<string, number[]>;
  publication_year?: number;
  doi?: string;
  host_venue?: { display_name?: string };
  primary_location?: { source?: { display_name?: string }; is_oa?: boolean };
  authorships?: { author: { display_name: string } }[];
}

interface OpenAlexResponse {
  results?: OpenAlexWork[];
}

export function buildPublicationDateFilter(
  yearFrom?: number | null,
  yearTo?: number | null,
): string | null {
  const filters: string[] = [];
  if (yearFrom) filters.push(`from_publication_date:${yearFrom}-01-01`);
  if (yearTo) filters.push(`to_publication_date:${yearTo}-12-31`);
  return filters.length ? filters.join(',') : null;
}

function rebuildAbstract(
  invertedIndex?: Record<string, number[]>,
): string | null {
  if (!invertedIndex) return null;
  const words: [string, number][] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) words.push([word, pos]);
  }
  words.sort((a, b) => a[1] - b[1]);
  return words.map((w) => w[0]).join(' ');
}

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(private prisma: PrismaService) {}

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

  private async fetchWithRetry(
    url: string,
    attempts = 4,
  ): Promise<OpenAlexResponse> {
    let lastErr: Error = new Error('OpenAlex: exhausted retries');
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'LitReview/1.0 (mailto:support@example.com)',
          },
        });

        if (res.status === 429) {
          const wait = 3 * (i + 1);
          this.logger.warn(`OpenAlex rate limited, waiting ${wait}s`);
          lastErr = new Error('OpenAlex: rate limited. Try again shortly.');
          await new Promise((r) => setTimeout(r, wait * 1000));
          continue;
        }

        if (!res.ok) {
          const text = await res.text();
          this.logger.error(`OpenAlex ${res.status} — ${text.slice(0, 200)}`);
          throw new Error(`OpenAlex error: ${res.status}`);
        }

        return (await res.json()) as OpenAlexResponse;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, i)));
      }
    }
    throw lastErr;
  }

  private buildUrl(
    query: string,
    perPage: number,
    page: number,
    mailtoParam: string,
    yearFrom?: number | null,
    yearTo?: number | null,
  ): string {
    let url =
      `https://api.openalex.org/works?search=${encodeURIComponent(query)}` +
      `&per-page=${Math.min(perPage, 200)}` +
      `&page=${page}`;
    const dateFilter = buildPublicationDateFilter(yearFrom, yearTo);
    if (dateFilter) url += `&filter=${encodeURIComponent(dateFilter)}`;
    return url + mailtoParam;
  }

  async fetchPapers(userId: string, projectId: string) {
    const project = await this.getOwnedProject(userId, projectId);
    if (!project.keywordsJson) {
      throw new BadRequestException('Generate keywords first before searching');
    }

    const fetchLimit = project.fetchLimit ?? 100;
    this.logger.log(`[SEARCH] Starting fetch — target: ${fetchLimit} papers`);

    const keywords = JSON.parse(project.keywordsJson) as Record<
      string,
      string[]
    >;

    // ── Build MULTIPLE queries (one per category + topic) ──
    const geoTerms = (keywords['Geography'] ?? []).slice(0, 2).join(' ');
    const queries: string[] = [];

    for (const [category, terms] of Object.entries(keywords)) {
      const shortList = terms.slice(0, 3).join(' ');
      if (category === 'Geography') {
        queries.push(shortList);
      } else {
        queries.push(`${shortList} ${geoTerms}`.trim());
      }
    }

    // Add raw topic as an additional query
    queries.push(project.topic);

    // Dedupe
    const uniqueQueries = Array.from(
      new Set(queries.filter((q) => q.length > 2)),
    );

    this.logger.log(`[SEARCH] Running ${uniqueQueries.length} queries:`);
    uniqueQueries.forEach((q, i) =>
      this.logger.log(`[SEARCH]   Q${i + 1}: "${q.slice(0, 100)}"`),
    );

    const mailtoParam = process.env.OPENALEX_EMAIL
      ? `&mailto=${encodeURIComponent(process.env.OPENALEX_EMAIL)}`
      : '';

    // ── Per-query fetch, track results separately for later interleave ──
    const perQueryLimit = 100;
    const seen = new Map<string, OpenAlexWork>();
    const perQuery: Map<string, OpenAlexWork[]> = new Map();
    let failedQueries = 0;

    for (let i = 0; i < uniqueQueries.length; i++) {
      const q = uniqueQueries[i];
      try {
        const data = await this.fetchWithRetry(
          this.buildUrl(
            q,
            perQueryLimit,
            1,
            mailtoParam,
            project.yearFrom,
            project.yearTo,
          ),
        );
        const results = data.results ?? [];

        const fresh: OpenAlexWork[] = [];
        for (const w of results) {
          if (!w.title || w.title.trim().length === 0) continue;
          const key = w.doi || w.id;
          if (!seen.has(key)) {
            seen.set(key, w);
            fresh.push(w);
          }
        }
        perQuery.set(q, fresh);

        this.logger.log(
          `[SEARCH]   Q${i + 1}: got ${results.length}, +${fresh.length} new (total ${seen.size})`,
        );
      } catch (err) {
        failedQueries += 1;
        this.logger.warn(
          `[SEARCH]   Q${i + 1} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        perQuery.set(q, []);
      }

      // Polite delay between queries
      if (i < uniqueQueries.length - 1) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    // ── Round-robin interleave: take 1 from each query, repeat ──
    // This prevents the first query's results from dominating the final set.
    const merged: OpenAlexWork[] = [];
    const cursors = new Map<string, number>();
    for (const q of uniqueQueries) cursors.set(q, 0);

    while (merged.length < fetchLimit) {
      let added = false;
      for (const q of uniqueQueries) {
        if (merged.length >= fetchLimit) break;
        const arr = perQuery.get(q) ?? [];
        const cur = cursors.get(q) ?? 0;
        if (cur < arr.length) {
          merged.push(arr[cur]);
          cursors.set(q, cur + 1);
          added = true;
        }
      }
      if (!added) break; // all queries exhausted
    }

    this.logger.log(
      `[SEARCH] Merged unique works: ${seen.size} (using ${merged.length} after interleave)`,
    );

    if (failedQueries === uniqueQueries.length) {
      throw new ServiceUnavailableException(
        'OpenAlex could not be reached for any search query. Existing search results were kept; please try again shortly.',
      );
    }

    // Replace only after at least one query succeeded; preserve imports and audit history.
    await this.prisma.source.deleteMany({
      where: { projectId, origin: 'AUTO_SEARCH' },
    });

    if (merged.length === 0) {
      await this.prisma.auditLog.create({
        data: {
          projectId,
          stage: 'RAW_FETCH',
          totalBefore: 0,
          totalAfter: 0,
          reason: `No results across ${uniqueQueries.length} queries (${failedQueries} query failures; year ${project.yearFrom ?? 'any'}–${project.yearTo ?? 'any'})`,
        },
      });
      return { fetched: 0 };
    }

    // ── Insert in chunks ──
    const chunkSize = 50;
    let created = 0;
    for (let i = 0; i < merged.length; i += chunkSize) {
      const chunk = merged.slice(i, i + chunkSize);
      const res = await this.prisma.$transaction(
        chunk.map((w) =>
          this.prisma.source.create({
            data: {
              projectId,
              doi: w.doi ?? null,
              title: w.title ?? 'Untitled',
              authors:
                w.authorships?.map((a) => a.author.display_name).join(', ') ??
                null,
              year: w.publication_year ?? null,
              journal: w.primary_location?.source?.display_name ?? null,
              abstract: rebuildAbstract(w.abstract_inverted_index),
              isOpenAccess: w.primary_location?.is_oa ?? false,
            },
          }),
        ),
      );
      created += res.length;
    }

    await this.prisma.auditLog.create({
      data: {
        projectId,
        stage: 'RAW_FETCH',
        totalBefore: seen.size,
        totalAfter: created,
        reason: `Interleaved ${uniqueQueries.length} queries (year ${project.yearFrom ?? 'any'}–${project.yearTo ?? 'any'}, limit ${fetchLimit})`,
      },
    });

    await this.prisma.project.update({
      where: { id: projectId },
      data: { status: 'FETCHING' },
    });

    this.logger.log(`[SEARCH] ✅ Done — created ${created} sources`);
    return { fetched: created, failedQueries };
  }
}
