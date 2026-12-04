import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SettingsService } from './settings.service';
import { CostService } from '../cost/cost.service';

class SetApiKeyDto {
  @IsString()
  @MinLength(20)
  apiKey: string;
}

class SetModelDto {
  @IsString()
  @MinLength(3)
  model: string;
}

@UseGuards(JwtAuthGuard)
@Controller('settings')
export class SettingsController {
  constructor(
    private settingsService: SettingsService,
    private costService: CostService,
  ) {}

  @Get('usage')
  getUsage(@CurrentUser() user: { id: string }) {
    return this.costService.getUsage(user.id);
  }

  @Get('api-key')
  getApiKey(@CurrentUser() user: { id: string }) {
    return this.settingsService.getApiKeyStatus(user.id);
  }

  @Put('api-key')
  setApiKey(@CurrentUser() user: { id: string }, @Body() dto: SetApiKeyDto) {
    return this.settingsService.setApiKey(user.id, dto.apiKey);
  }

  @Post('api-key/test')
  testApiKey(@CurrentUser() user: { id: string }, @Body() dto: SetApiKeyDto) {
    return this.settingsService.testApiKey(user.id, dto.apiKey);
  }

  @Delete('api-key')
  removeApiKey(@CurrentUser() user: { id: string }) {
    return this.settingsService.removeApiKey(user.id);
  }

  @Get('model')
  getModel(@CurrentUser() user: { id: string }) {
    return this.settingsService.getModel(user.id);
  }

  @Put('model')
  setModel(@CurrentUser() user: { id: string }, @Body() dto: SetModelDto) {
    return this.settingsService.setModel(user.id, dto.model);
  }
}
