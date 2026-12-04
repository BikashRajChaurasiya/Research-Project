import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

// Budget guardrail estimate (~$0.50 per 1M tokens), not provider-reported billing.
const COST_PER_TOKEN = 0.0000005;

@Injectable()
export class CostService {
  constructor(private prisma: PrismaService) {}

  private async startCurrentCycle(userId: string) {
    const now = new Date();
    const cycleStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    await this.prisma.user.updateMany({
      where: { id: userId, monthlyBudgetResetAt: { lt: cycleStart } },
      data: { monthlyTokenUsed: 0, monthlyBudgetResetAt: cycleStart },
    });
  }

  async getUsage(userId: string) {
    await this.startCurrentCycle(userId);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');
    return {
      used: user.monthlyTokenUsed,
      limit: user.monthlyBudgetLimit,
      remaining: Math.max(0, user.monthlyBudgetLimit - user.monthlyTokenUsed),
      cycleResetsAt: new Date(
        Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1),
      ),
    };
  }

  estimateCost(tokens: number): number {
    return Number((tokens * COST_PER_TOKEN).toFixed(6));
  }

  async checkBudget(userId: string, estimatedTokens: number) {
    await this.startCurrentCycle(userId);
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
    await this.startCurrentCycle(userId);
    const cost = this.estimateCost(tokens);
    await this.prisma.user.update({
      where: { id: userId },
      data: { monthlyTokenUsed: { increment: cost } },
    });
    return cost;
  }
}
