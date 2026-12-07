import { Module } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmModule } from '../llm/llm.module';
import { CostModule } from '../cost/cost.module';
import { AcademicDocumentsController } from './academic-documents.controller';
import { AcademicDocumentsService } from './academic-documents.service';

@Module({
  imports: [LlmModule, CostModule],
  controllers: [AcademicDocumentsController],
  providers: [AcademicDocumentsService, PrismaService],
})
export class AcademicDocumentsModule {}
