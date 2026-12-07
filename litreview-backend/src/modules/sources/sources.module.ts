import { Module } from '@nestjs/common';
import { SourcesController } from './sources.controller';
import { SourcesService } from './sources.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmModule } from '../llm/llm.module';
import { CostModule } from '../cost/cost.module';

@Module({
  imports: [LlmModule, CostModule],
  controllers: [SourcesController],
  providers: [SourcesService, PrismaService],
})
export class SourcesModule {}
