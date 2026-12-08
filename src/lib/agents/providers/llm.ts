import type { LLMCompletionResult, LLMMessage, LLMProvider } from '../types';

const OPENAI_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10.0 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2.0, output: 8.0 },
};

export function estimateOpenAICost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = OPENAI_PRICING_PER_1M[model] ?? OPENAI_PRICING_PER_1M['gpt-4o-mini'];
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return Number((inputCost + outputCost).toFixed(6));
}

export class OpenAIProvider implements LLMProvider {
  public readonly name = 'openai';
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async complete(params: {
    model: string;
    messages: LLMMessage[];
    temperature?: number;
    jsonMode?: boolean;
  }): Promise<LLMCompletionResult> {
    const model = params.model || 'gpt-4o-mini';
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: params.messages,
        temperature: params.temperature ?? 0.6,
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error (${response.status}): ${errorText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      model?: string;
    };

    const content = data.choices?.[0]?.message?.content ?? '';
    const inputTokens = data.usage?.prompt_tokens ?? 0;
    const outputTokens = data.usage?.completion_tokens ?? 0;
    const resolvedModel = data.model ?? model;

    return {
      content,
      inputTokens,
      outputTokens,
      model: resolvedModel,
      estimatedCostUsd: estimateOpenAICost(resolvedModel, inputTokens, outputTokens),
    };
  }
}

export function createLLMProvider(provider: string, apiKey: string): LLMProvider {
  switch (provider.toLowerCase()) {
    case 'openai':
    default:
      return new OpenAIProvider(apiKey);
  }
}
