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
  choices?: {
    message?: { content?: string | { text?: string }[] };
    delta?: { content?: string | { text?: string }[] };
    finish_reason?: string | null;
  }[];
  usage?: { total_tokens?: number };
  completed?: boolean;
}

function parseOpenRouterResponse(
  body: string,
  contentType: string,
): OpenRouterResponse {
  const normalizedBody = body.replace(/^\uFEFF/, '').trim();
  if (contentType.includes('text/event-stream')) {
    const chunks = normalizedBody
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);
    let doneMarker = false;
    const events: OpenRouterResponse[] = [];
    for (const chunk of chunks) {
      if (chunk === '[DONE]') {
        doneMarker = true;
        break;
      }
      try {
        events.push(JSON.parse(chunk) as OpenRouterResponse);
      } catch (error) {
        if (
          !events.some((event) =>
            event.choices?.some((choice) => choice.finish_reason),
          )
        ) {
          throw error;
        }
        break;
      }
    }
    const text = events
      .flatMap((event) => event.choices ?? [])
      .map((choice) => choice.delta?.content ?? choice.message?.content ?? '')
      .map((content) =>
        typeof content === 'string'
          ? content
          : content
              .map((part) =>
                typeof part === 'string' ? part : (part.text ?? ''),
              )
              .join(''),
      )
      .join('');
    const usage = events.find((event) => event.usage)?.usage;
    const finishReason = events
      .flatMap((event) => event.choices ?? [])
      .find((choice) => choice.finish_reason)?.finish_reason;
    return {
      choices: [{ message: { content: text }, finish_reason: finishReason }],
      usage,
      completed: doneMarker || !!finishReason,
    };
  }
  return {
    ...(JSON.parse(normalizedBody) as OpenRouterResponse),
    completed: true,
  };
}

async function readCompletionResponse(
  response: Response,
): Promise<OpenRouterResponse> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('text/event-stream')) {
    return parseOpenRouterResponse(await response.text(), contentType);
  }

  if (!response.body)
    throw new Error('OpenRouter returned an empty response stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      body += decoder.decode(value, { stream: !done });
      if (done) break;
    }
  } catch (error) {
    // Preserve a complete answer if the connection drops after its finish event.
    const partial = parseOpenRouterResponse(body, contentType);
    if (partial.completed) return partial;
    throw error;
  }

  const result = parseOpenRouterResponse(body, contentType);
  if (!result.completed)
    throw new Error('The provider stream ended before completion.');
  return result;
}

const DEFAULT_FREE_MODEL = 'openrouter/free';

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private serverKey = process.env.OPENROUTER_API_KEY;

  async validateApiKey(apiKey: string): Promise<void> {
    let response: Response;
    try {
      response = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'OpenRouter could not be reached to verify the API key.',
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new BadRequestException(
        'OpenRouter rejected this API key. Check that it is active and copied correctly.',
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `OpenRouter key verification failed (HTTP ${response.status}). Please retry shortly.`,
      );
    }

    try {
      const result = (await response.json()) as { data?: unknown };
      if (!result.data || typeof result.data !== 'object') {
        throw new Error('Missing API key metadata.');
      }
    } catch {
      throw new BadGatewayException(
        'OpenRouter returned an unreadable key verification response.',
      );
    }
  }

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
    const completionUrl = 'https://openrouter.ai/api/v1/chat/completions';
    const completionHeaders = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
      'HTTP-Referer':
        process.env.PUBLIC_FRONTEND_URL ||
        process.env.FRONTEND_URL?.split(',')[0]?.trim() ||
        'http://localhost:3004',
      'X-Title': 'LitReview',
    };
    const fetchCompletion = (
      timeoutMs = 150_000,
      requestedModel = model,
      stream = true,
    ) =>
      fetch(completionUrl, {
        method: 'POST',
        headers: completionHeaders,
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model: requestedModel,
          max_tokens: maxTokens,
          stream,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        response = await fetchCompletion();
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
      data = await readCompletionResponse(response);
    } catch (error) {
      this.logger.warn(
        `[LLM] Provider response stream interrupted: status=${response.status}, contentType="${response.headers.get('content-type') ?? 'not provided'}", error=${error instanceof Error ? `${error.name}: ${error.message.slice(0, 120)}` : 'unknown'}. Retrying once.`,
      );
      // Avoid pinning recovery to a single free model that may be unavailable.
      // OpenRouter's free router selects from its current compatible catalog.
      const retryModel = DEFAULT_FREE_MODEL;
      if (retryModel !== model) {
        this.logger.warn(
          `[LLM] Retrying interrupted request with fallback model="${retryModel}" using a non-streaming response.`,
        );
      } else {
        this.logger.warn(
          `[LLM] Retrying interrupted free-router request with a non-streaming response.`,
        );
      }
      let retryResponse: Response;
      try {
        retryResponse = await fetchCompletion(120_000, retryModel, false);
      } catch {
        throw new ServiceUnavailableException(
          `The selected model timed out, and the retry with "${retryModel}" could not connect. Check the backend connection and try again.`,
        );
      }
      if (!retryResponse.ok) {
        throw new ServiceUnavailableException(
          `OpenRouter retry failed (HTTP ${retryResponse.status}). Check the API key, selected model, and provider availability, then retry.`,
        );
      }
      response = retryResponse;
      try {
        data = await readCompletionResponse(retryResponse);
      } catch (retryError) {
        this.logger.warn(
          `[LLM] Provider retry stream interrupted on model="${retryModel}": status=${retryResponse.status}, error=${retryError instanceof Error ? `${retryError.name}: ${retryError.message.slice(0, 120)}` : 'unknown'}.`,
        );
        throw new ServiceUnavailableException(
          `The AI provider interrupted both the original request and the non-streaming retry using "${retryModel}". Check backend network access, API key status, and model availability in AI Settings.`,
        );
      }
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
