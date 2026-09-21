import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async getApiKeyStatus(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return {
      hasKey: !!user?.openRouterApiKey,
      keyPreview: user?.openRouterApiKey ? `${user.openRouterApiKey.slice(0, 12)}...` : null,
    };
  }

  async setApiKey(userId: string, apiKey: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { openRouterApiKey: apiKey } });
    return { message: 'API key saved' };
  }

  async removeApiKey(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { openRouterApiKey: null } });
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
    await this.prisma.user.update({ where: { id: userId }, data: { preferredModel: model } });
    return { message: 'Model preference saved', preferredModel: model };
  }
}