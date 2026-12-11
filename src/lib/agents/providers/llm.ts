import type { LLMCompletionResult, LLMMessage, LLMProvider } from '../types';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';

const OPENAI_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10.0 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2.0, output: 8.0 },
};

const GEMINI_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
  'gemini-2.5-flash-lite': { input: 0.075, output: 0.3 },
  'gemini-2.5-pro': { input: 1.25, output: 10.0 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
};

const GROQ_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'llama-3.3-70b-versatile': { input: 0.59, output: 0.79 },
  'llama-3.1-8b-instant': { input: 0.05, output: 0.08 },
  'mixtral-8x7b-32768': { input: 0.24, output: 0.24 },
};

export function estimateOpenAICost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = OPENAI_PRICING_PER_1M[model] ?? OPENAI_PRICING_PER_1M['gpt-4o-mini'];
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return Number((inputCost + outputCost).toFixed(6));
}

export function estimateGeminiCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = GEMINI_PRICING_PER_1M[model] ?? GEMINI_PRICING_PER_1M[DEFAULT_GEMINI_MODEL];
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return Number((inputCost + outputCost).toFixed(6));
}

export function estimateGroqCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = GROQ_PRICING_PER_1M[model] ?? GROQ_PRICING_PER_1M[DEFAULT_GROQ_MODEL];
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

export class GeminiProvider implements LLMProvider {
  public readonly name = 'gemini';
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
    const requestedModel = params.model?.trim() || DEFAULT_GEMINI_MODEL;
    const model = requestedModel.startsWith('gemini-') ? requestedModel : DEFAULT_GEMINI_MODEL;

    const systemMessages = params.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');

    const contents = params.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: systemMessages || 'Continue.' }] });
    }

    const isVertexExpressKey = this.apiKey.trim().startsWith('AQ.');
    const endpoint = isVertexExpressKey
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
          model
        )}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`;

    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: params.temperature ?? 0.6,
        ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    if (systemMessages) {
      payload.systemInstruction = {
        parts: [{ text: systemMessages }],
      };
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey.trim(),
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google Gemini API error (${response.status}): ${errorText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
      modelVersion?: string;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const content = parts.map((p) => p.text ?? '').join('');
    const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
    const resolvedModel = data.modelVersion || model;

    return {
      content,
      inputTokens,
      outputTokens,
      model: resolvedModel,
      estimatedCostUsd: estimateGeminiCost(model, inputTokens, outputTokens),
    };
  }
}

export class GroqProvider implements LLMProvider {
  public readonly name = 'groq';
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
    const requestedModel = params.model?.trim() || DEFAULT_GROQ_MODEL;
    const isIncompatibleModel =
      requestedModel.startsWith('gpt-') || requestedModel.startsWith('gemini-');
    const model = isIncompatibleModel ? DEFAULT_GROQ_MODEL : requestedModel;

    // Groq requires the word "json" in messages when json_object response_format is enabled
    let messages = params.messages;
    if (params.jsonMode && !messages.some((m) => /json/i.test(m.content))) {
      messages = [
        { role: 'system', content: 'Responda estritamente em formato JSON válido.' },
        ...messages,
      ];
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: params.temperature ?? 0.6,
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq API error (${response.status}): ${errorText.slice(0, 300)}`);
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
      estimatedCostUsd: estimateGroqCost(resolvedModel, inputTokens, outputTokens),
    };
  }
}

export function createLLMProvider(provider: string, apiKey: string): LLMProvider {
  switch (provider.toLowerCase()) {
    case 'groq':
      return new GroqProvider(apiKey);
    case 'gemini':
    case 'google':
    case 'google_gemini':
      return new GeminiProvider(apiKey);
    case 'openai':
    default:
      return new OpenAIProvider(apiKey);
  }
}
