import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AcademicDocumentType } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { markdownToDocxBuffer } from '../../common/utils/markdown-to-docx';
import { markdownToPdfStream } from '../../common/utils/markdown-to-pdf';
import {
  AcademicDocumentsService,
  parseAcademicDocumentType,
} from './academic-documents.service';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/academic-documents')
export class AcademicDocumentsController {
  constructor(private documents: AcademicDocumentsService) {}

  @Post(':type/generate')
  generate(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('type') rawType: string,
  ) {
    return this.documents.generate(
      user.id,
      projectId,
      parseAcademicDocumentType(rawType),
    );
  }

  @Get(':type/latest')
  latest(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('type') rawType: string,
  ) {
    return this.documents.getLatest(
      user.id,
      projectId,
      parseAcademicDocumentType(rawType),
    );
  }

  @Get(':type/versions')
  versions(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('type') rawType: string,
  ) {
    return this.documents.listVersions(
      user.id,
      projectId,
      parseAcademicDocumentType(rawType),
    );
  }

  @Get(':type/export.docx')
  async exportDocx(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('type') rawType: string,
    @Query('version') requestedVersion: string | undefined,
    @Res() response: Response,
  ) {
    const type = parseAcademicDocumentType(rawType);
    const version = this.parseVersion(requestedVersion);
    const document = version
      ? await this.documents.getVersion(user.id, projectId, type, version)
      : await this.documents.getLatest(user.id, projectId, type);
    const title =
      type === AcademicDocumentType.TERM_PAPER
        ? 'Term Paper Draft'
        : 'Thesis Draft';
    const buffer = await markdownToDocxBuffer(document.contentMarkdown, title);
    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${type.toLowerCase()}-v${document.version}.docx"`,
      'Cache-Control': 'private, no-store',
    });
    response.send(buffer);
  }

  @Get(':type/export.pdf')
  async exportPdf(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('type') rawType: string,
    @Query('version') requestedVersion: string | undefined,
    @Res() response: Response,
  ) {
    const type = parseAcademicDocumentType(rawType);
    const version = this.parseVersion(requestedVersion);
    const document = version
      ? await this.documents.getVersion(user.id, projectId, type, version)
      : await this.documents.getLatest(user.id, projectId, type);
    const title =
      type === AcademicDocumentType.TERM_PAPER
        ? 'Term Paper Draft'
        : 'Thesis Draft';
    const pdf = markdownToPdfStream(
      document.contentMarkdown,
      title,
      document.createdAt,
    ) as unknown as {
      pipe: (destination: Response) => unknown;
      end: () => void;
    };
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${type.toLowerCase()}-v${document.version}.pdf"`,
      'Cache-Control': 'private, no-store',
    });
    pdf.pipe(response);
    pdf.end();
  }

  private parseVersion(requested: string | undefined): number | undefined {
    if (requested === undefined) return undefined;
    const value = Number(requested);
    if (!Number.isInteger(value) || value < 1) {
      throw new BadRequestException(
        'Document version must be a positive integer',
      );
    }
    return value;
  }
}
