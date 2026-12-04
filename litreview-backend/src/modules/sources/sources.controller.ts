import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SourcesService } from './sources.service';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/sources')
export class SourcesController {
  constructor(private sourcesService: SourcesService) {}

  @Post('import-structured')
  importStructured(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Body() body: { items: unknown },
  ) {
    return this.sourcesService.importStructured(
      user.id,
      projectId,
      body.items as never[],
    );
  }

  @Post('import-text')
  importFromText(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Body() body: { text: string },
  ) {
    return this.sourcesService.importFromText(user.id, projectId, body.text);
  }
}
