import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { FilterService } from './filter.service';
import { UpdateTriageDto } from './dto/update-triage.dto';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId')
export class FilterController {
  constructor(private filterService: FilterService) {}

  @Post('filter/run')
  run(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.filterService.runFilters(user.id, projectId);
  }

  @Get('triage')
  getTriage(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.filterService.getTriageList(user.id, projectId);
  }

  @Patch('triage/:sourceId')
  updateTriage(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Param('sourceId') sourceId: string,
    @Body() dto: UpdateTriageDto,
  ) {
    return this.filterService.updateTriage(
      user.id,
      projectId,
      sourceId,
      dto.isFinalKept,
    );
  }
}
