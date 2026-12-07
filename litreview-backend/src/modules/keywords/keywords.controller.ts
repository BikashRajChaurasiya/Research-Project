import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { KeywordsService } from './keywords.service';
import { UpdateKeywordsDto } from './dto/update-keywords.dto';

@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/keywords')
export class KeywordsController {
  constructor(private keywordsService: KeywordsService) {}

  @Post('generate')
  generate(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.keywordsService.generate(user.id, projectId);
  }

  @Get()
  get(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
  ) {
    return this.keywordsService.getKeywords(user.id, projectId);
  }

  @Put()
  update(
    @CurrentUser() user: { id: string },
    @Param('projectId') projectId: string,
    @Body() dto: UpdateKeywordsDto,
  ) {
    return this.keywordsService.updateKeywords(
      user.id,
      projectId,
      dto.keywords,
    );
  }
}
