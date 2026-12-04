import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CostModule } from '../cost/cost.module';
import { LlmModule } from '../llm/llm.module';

@Module({
  controllers: [SettingsController],
  imports: [CostModule, LlmModule],
  providers: [SettingsService, PrismaService],
})
export class SettingsModule {}
