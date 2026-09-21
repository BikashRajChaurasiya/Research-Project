import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmModule } from '../llm/llm.module';
import { CostModule } from '../cost/cost.module';

@Module({
  imports: [LlmModule, CostModule],
  controllers: [ReportController],
  providers: [ReportService, PrismaService],
})
export class ReportModule {}
