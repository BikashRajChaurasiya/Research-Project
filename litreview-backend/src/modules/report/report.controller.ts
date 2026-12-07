import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ReportService } from './report.service';
import { markdownToDocxBuffer } from '../../common/utils/markdown-to-docx';
import { PrismaService } from '../../prisma/prisma.service';
import { markdownToPdfStream } from '../../common/utils/markdown-to-pdf';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/report')
export class ReportController {
  constructor(
    private reportService: ReportService,
    private prisma: PrismaService,
  ) {}

  @Post('generate')
  generate(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.reportService.generate(user.id, projectId);
  }

  @Get('latest')
  getLatest(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.reportService.getLatest(user.id, projectId);
  }

  @Get('versions')
  listVersions(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.reportService.listVersions(user.id, projectId);
  }

  @Get('export.docx')
  async exportDocx(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Query('version') requestedVersion: string | undefined,
    @Res() res: Response,
  ) {
    const versionNumber =
      requestedVersion === undefined ? undefined : Number(requestedVersion);
    if (
      versionNumber !== undefined &&
      (!Number.isInteger(versionNumber) || versionNumber < 1)
    ) {
      throw new BadRequestException(
        'Report version must be a positive integer',
      );
    }
    const latest =
      versionNumber === undefined
        ? await this.reportService.getLatest(user.id, projectId)
        : await this.reportService.getVersion(
            user.id,
            projectId,
            versionNumber,
          );
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });

    const buffer = await markdownToDocxBuffer(
      latest.contentMarkdown,
      project?.topic ?? 'Literature Review',
    );

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="research-paper-v${latest.version}.docx"`,
    });
    res.send(buffer);
  }

  @Get('export.pdf')
  async exportPdf(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Query('version') requestedVersion: string | undefined,
    @Res() res: Response,
  ) {
    const versionNumber =
      requestedVersion === undefined ? undefined : Number(requestedVersion);
    if (
      versionNumber !== undefined &&
      (!Number.isInteger(versionNumber) || versionNumber < 1)
    ) {
      throw new BadRequestException(
        'Report version must be a positive integer',
      );
    }
    const report =
      versionNumber === undefined
        ? await this.reportService.getLatest(user.id, projectId)
        : await this.reportService.getVersion(
            user.id,
            projectId,
            versionNumber,
          );
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    const title = project?.topic ?? 'Literature Review';
    const safeName =
      title
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'Research_Report';
    const date = report.createdAt.toISOString().slice(0, 10);
    const pdf = markdownToPdfStream(
      report.contentMarkdown,
      title,
      report.createdAt,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Report_${safeName}_${date}.pdf"`,
      'Cache-Control': 'private, no-store',
    });
    pdf.pipe(res);
    pdf.end();
  }
}
