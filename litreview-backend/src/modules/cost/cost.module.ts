import { Module } from '@nestjs/common';
import { CostService } from './cost.service';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  providers: [CostService, PrismaService],
  exports: [CostService],
})
export class CostModule {}
