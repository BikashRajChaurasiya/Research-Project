import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

// Flat estimate: ~$0.50 per 1M tokens (rough blended rate for cheap models).
// Good enough for a budget guardrail, not meant to be exact billing.
const COST_PER_TOKEN = 0.0000005;

@Injectable()
export class CostService {
  constructor(private prisma: PrismaService) {}

  estimateCost(tokens: number): number {
    return Number((tokens * COST_PER_TOKEN).toFixed(6));
  }

  async checkBudget(userId: string, estimatedTokens: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    const estimatedCost = this.estimateCost(estimatedTokens);
    const projected = user.monthlyTokenUsed + estimatedCost;

    if (projected > user.monthlyBudgetLimit) {
      throw new BadRequestException(
        `This action would exceed your monthly budget ($${user.monthlyBudgetLimit}). ` +
        `Used so far: $${user.monthlyTokenUsed.toFixed(4)}, this action: ~$${estimatedCost.toFixed(4)}.`,
      );
    }
    return estimatedCost;
  }

  async recordUsage(userId: string, tokens: number) {
    const cost = this.estimateCost(tokens);
    await this.prisma.user.update({
      where: { id: userId },
      data: { monthlyTokenUsed: { increment: cost } },
    });
    return cost;
  }
}
