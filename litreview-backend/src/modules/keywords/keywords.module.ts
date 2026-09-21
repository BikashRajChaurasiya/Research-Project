import { Module } from '@nestjs/common';
import { KeywordsController } from './keywords.controller';
import { KeywordsService } from './keywords.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmModule } from '../llm/llm.module';
import { CostModule } from '../cost/cost.module';

@Module({
  imports: [LlmModule, CostModule],
  controllers: [KeywordsController],
  providers: [KeywordsService, PrismaService],
})
export class KeywordsModule {}
