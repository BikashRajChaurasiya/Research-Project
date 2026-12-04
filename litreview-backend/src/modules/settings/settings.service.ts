import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
} from '../../common/utils/secret-crypto';
import { LlmService } from '../llm/llm.service';
import { CostService } from '../cost/cost.service';

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private llm: LlmService,
    private cost: CostService,
  ) {}

  async testApiKey(userId: string, apiKey: string) {
    await this.cost.checkBudget(userId, 100);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const result = await this.llm.complete(
      'Reply with the single word OK.',
      apiKey.trim(),
      user?.preferredModel,
      8,
    );
    const estimatedCost = await this.cost.recordUsage(
      userId,
      result.estimatedTokens,
    );
    return {
      valid: true,
      model: user?.preferredModel ?? 'openrouter/free',
      estimatedCost,
    };
  }

  async getApiKeyStatus(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const storedKey = user?.openRouterApiKey;
    if (storedKey && !isEncryptedSecret(storedKey)) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { openRouterApiKey: encryptSecret(storedKey) },
      });
    }
    const key = storedKey ? decryptSecret(storedKey) : null;
    return {
      hasKey: !!key,
      keyPreview: key ? `${key.slice(0, 12)}...` : null,
    };
  }

  async setApiKey(userId: string, apiKey: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { openRouterApiKey: encryptSecret(apiKey.trim()) },
    });
    return { message: 'API key saved' };
  }

  async removeApiKey(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { openRouterApiKey: null },
    });
    return { message: 'API key removed' };
  }

  async getModel(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return {
      preferredModel: user?.preferredModel,
      browseModelsUrl: 'https://openrouter.ai/models',
      freeModelsUrl: 'https://openrouter.ai/models?max_price=0',
    };
  }

  async setModel(userId: string, model: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { preferredModel: model },
    });
    return { message: 'Model preference saved', preferredModel: model };
  }
}
