import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { decryptSecret } from '../../common/utils/secret-crypto';

interface LlmResult {
  text: string;
  estimatedTokens: number;
}

interface OpenRouterResponse {
  choices?: { message?: { content?: string | { text?: string }[] } }[];
  usage?: { total_tokens?: number };
}

const DEFAULT_FREE_MODEL = 'openrouter/free';

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private serverKey = process.env.OPENROUTER_API_KEY;

  async complete(
    prompt: string,
    userApiKey?: string | null,
    userModel?: string | null,
    maxTokens = 6000,
  ): Promise<LlmResult> {
    const apiKey = userApiKey ? decryptSecret(userApiKey) : this.serverKey;
    const model = userModel || DEFAULT_FREE_MODEL;

    this.logger.log(
      `[LLM] model="${model}", keySource=${userApiKey ? 'user' : 'server'}`,
    );

    if (!apiKey) {
      throw new BadRequestException(
        'Connect an OpenRouter API key in Settings to use AI features.',
      );
    }

    let response: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        response = await fetch(
          'https://openrouter.ai/api/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer':
                process.env.PUBLIC_FRONTEND_URL ||
                process.env.FRONTEND_URL?.split(',')[0]?.trim() ||
                'http://localhost:3004',
              'X-Title': 'LitReview',
            },
            signal: AbortSignal.timeout(90_000),
            body: JSON.stringify({
              model,
              max_tokens: maxTokens,
              messages: [{ role: 'user', content: prompt }],
            }),
          },
        );
      } catch {
        if (attempt === 2)
          throw new ServiceUnavailableException(
            'The AI provider could not be reached. Check the server network and retry.',
          );
      }

      if (response?.ok) break;
      if (response && response.status !== 429 && response.status < 500) {
        if (response.status === 401)
          throw new BadRequestException(
            'The OpenRouter API key is invalid. Check it in Settings.',
          );
        if (response.status === 402)
          throw new BadRequestException(
            'The OpenRouter account has insufficient credits.',
          );
        if (response.status === 404)
          throw new BadRequestException(
            `The selected model "${model}" is unavailable. Check the model ID in Settings.`,
          );
        throw new BadGatewayException(
          `The AI provider rejected the request (HTTP ${response.status}).`,
        );
      }
      if (attempt < 2) {
        const retryAfter = Number(response?.headers.get('retry-after'));
        const waitMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 10_000)
            : 750 * (attempt + 1);
        this.logger.warn(
          `AI provider temporarily unavailable; retrying in ${waitMs}ms.`,
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    if (!response?.ok) {
      throw new ServiceUnavailableException(
        'The AI provider is busy or temporarily unavailable. Please retry shortly.',
      );
    }

    let data: OpenRouterResponse;
    try {
      data = (await response.json()) as OpenRouterResponse;
    } catch {
      throw new BadGatewayException(
        'The AI provider returned an unreadable response.',
      );
    }
    const messageContent = data.choices?.[0]?.message?.content;
    const text = Array.isArray(messageContent)
      ? messageContent
          .map((part) => (typeof part === 'string' ? part : (part.text ?? '')))
          .join('')
      : typeof messageContent === 'string'
        ? messageContent
        : '';
    if (!text.trim())
      throw new BadGatewayException(
        'The AI provider returned an empty response. Try another model.',
      );
    const estimatedTokens =
      data.usage?.total_tokens ?? Math.ceil((prompt.length + text.length) / 4);
    this.logger.log(`[LLM] OK — ${estimatedTokens} tokens`);
    return { text, estimatedTokens };
  }
}
