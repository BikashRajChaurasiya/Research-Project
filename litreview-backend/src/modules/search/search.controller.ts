import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SearchService } from './search.service';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/search')
export class SearchController {
  constructor(private searchService: SearchService) {}

  @Post('fetch')
  fetch(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.searchService.fetchPapers(user.id, projectId);
  }
}
