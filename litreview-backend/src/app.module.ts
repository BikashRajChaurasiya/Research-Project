import 'dotenv/config';
import { Module } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { KeywordsModule } from './modules/keywords/keywords.module';
import { SearchModule } from './modules/search/search.module';
import { FilterModule } from './modules/filter/filter.module';
import { ReportModule } from './modules/report/report.module';
import { LlmModule } from './modules/llm/llm.module';
import { CostModule } from './modules/cost/cost.module';
import { SettingsModule } from './modules/settings/settings.module';
import { SourcesModule } from './modules/sources/sources.module';
import { HealthController } from './health.controller';
import { PrismaService } from './prisma/prisma.service';
import { AcademicDocumentsModule } from './modules/academic-documents/academic-documents.module';

@Module({
  controllers: [HealthController],
  providers: [PrismaService],
  imports: [
    AuthModule,
    ProjectsModule,
    LlmModule,
    CostModule,
    KeywordsModule,
    SearchModule,
    FilterModule,
    ReportModule,
    SettingsModule,
    SourcesModule,
    AcademicDocumentsModule,
  ],
})
export class AppModule {}
