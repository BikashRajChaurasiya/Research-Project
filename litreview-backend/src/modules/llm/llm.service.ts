import { Injectable, Logger } from '@nestjs/common';

interface LlmResult {
  text: string;
  estimatedTokens: number;
}

const DEFAULT_FREE_MODEL = 'meta-llama/llama-3.2-3b-instruct:free';

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private serverKey = process.env.OPENROUTER_API_KEY;

  private async withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
    let lastErr: any;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        const wait = 500 * Math.pow(2, i);
        this.logger.warn(
          `LLM call failed (attempt ${i + 1}/${attempts}), retrying in ${wait}ms`,
        );
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    throw lastErr;
  }

  async complete(
    prompt: string,
    userApiKey?: string | null,
    userModel?: string | null,
  ): Promise<LlmResult> {
    const apiKey = userApiKey || this.serverKey;
    const model = userModel || DEFAULT_FREE_MODEL;

    this.logger.log(
      `[LLM] model="${model}", keySource=${userApiKey ? 'user' : 'server'}`,
    );

    if (!apiKey) {
      this.logger.warn('[DEV MODE] No API key (user or server) — returning stub LLM response');
      return {
        text: `[DEV MODE STUB RESPONSE]\nPrompt received (${prompt.length} chars). Add your OpenRouter API key in Settings for real output.`,
        estimatedTokens: Math.ceil(prompt.length / 4),
      };
    }

    return this.withRetry(async () => {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:3004',
          'X-Title': 'LitReview',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        this.logger.error(`[LLM] OpenRouter ${res.status} — ${body}`);

        if (res.status === 429) throw new Error('Rate limited by OpenRouter');
        if (res.status === 401) throw new Error('Invalid OpenRouter API key');
        if (res.status === 402) throw new Error('Insufficient OpenRouter credits');
        if (res.status === 404)
          throw new Error(`Model not found: "${model}" — ${body}`);
        throw new Error(`OpenRouter error: ${res.status} — ${body}`);
      }

      const data = await res.json();
      const text = data.choices?.[0]?.message?.content ?? '';
      const estimatedTokens =
        data.usage?.total_tokens ?? Math.ceil((prompt.length + text.length) / 4);

      this.logger.log(`[LLM] OK — ${estimatedTokens} tokens`);
      return { text, estimatedTokens };
    });
  }
}