import type { AiResult, AiUsage, ChatMessage } from './types';
import { getRuntimeApiKey } from './api-key-store';

export type AiErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_AUTH_ERROR'
  | 'AI_QUOTA_EXCEEDED'
  | 'AI_RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'AI_BAD_RESPONSE';

export class AiError extends Error {
  readonly code: AiErrorCode;
  readonly httpStatus: number;
  readonly retryable: boolean;

  constructor(
    code: AiErrorCode,
    message: string,
    httpStatus: number,
    retryable: boolean,
  ) {
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

type DeepSeekConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
};

export type ReasoningEffort = 'low' | 'high' | 'max';

export type ChatOptions = {
  temperature?: number;
  maxTokens?: number;
  thinking?: boolean;
  reasoningEffort?: ReasoningEffort;
};

export type StreamChatOptions = ChatOptions & {
  signal?: AbortSignal;
};

function thinkingRequestOptions(
  options: ChatOptions,
): Record<string, unknown> {
  if (options.thinking === undefined && options.reasoningEffort === undefined) {
    return {};
  }
  return {
    ...(options.thinking !== undefined
      ? { thinking: { type: options.thinking ? 'enabled' : 'disabled' } }
      : {}),
    ...(options.reasoningEffort !== undefined
      ? { reasoning_effort: options.reasoningEffort }
      : {}),
  };
}

const PLACEHOLDER_API_KEYS = new Set([
  'your_api_key_here',
  'APIキー入力',
  'ここに取得したAPIキー',
]);

function getConfiguredApiKey(): string | undefined {
  const stored = getRuntimeApiKey();
  if (stored) return stored;
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key || PLACEHOLDER_API_KEYS.has(key)) return undefined;
  return key;
}

export function isDeepSeekConfigured(): boolean {
  return Boolean(getConfiguredApiKey());
}

export type AiProviderLabel = 'deepseek' | 'gemini' | 'openai_compatible';

export function getAiProviderLabel(): AiProviderLabel {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (
    explicit === 'deepseek' ||
    explicit === 'gemini' ||
    explicit === 'openai_compatible'
  ) {
    return explicit;
  }
  if (explicit === 'openai') return 'openai_compatible';

  const baseUrl = process.env.DEEPSEEK_BASE_URL?.trim() ?? '';
  if (baseUrl.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (
    baseUrl.includes('openai.com') ||
    baseUrl.includes('groq.com') ||
    baseUrl.includes('openrouter.ai')
  ) {
    return 'openai_compatible';
  }
  return 'deepseek';
}

export function getDeepSeekConfig(): DeepSeekConfig {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    throw new AiError(
      'AI_NOT_CONFIGURED',
      'DeepSeekのAPIキーが設定されていません',
      503,
      false,
    );
  }
  const baseUrl = (
    process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com/v1'
  ).replace(/\/+$/, '');
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const timeoutMs = Number(process.env.DEEPSEEK_TIMEOUT_MS ?? 30000);
  const maxRetries = Number(process.env.DEEPSEEK_MAX_RETRIES ?? 1);

  return {
    apiKey,
    baseUrl,
    model,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
    maxRetries:
      Number.isInteger(maxRetries) && maxRetries >= 0
        ? Math.min(maxRetries, 3)
        : 1,
  };
}

async function httpError(response: Response): Promise<AiError> {
  if (response.status === 401 || response.status === 403) {
    return new AiError(
      'AI_AUTH_ERROR',
      'DeepSeekの認証に失敗しました。サーバー設定を確認してください',
      502,
      false,
    );
  }
  if (response.status === 402) {
    return new AiError(
      'AI_QUOTA_EXCEEDED',
      'DeepSeekの残高が不足しています',
      503,
      false,
    );
  }
  if (response.status === 429) {
    return new AiError(
      'AI_RATE_LIMITED',
      'DeepSeekのレート制限に達しました。少し待って再試行してください',
      429,
      true,
    );
  }
  if (response.status >= 500) {
    return new AiError(
      'AI_UNAVAILABLE',
      'DeepSeekが一時的に利用できません',
      503,
      true,
    );
  }
  return new AiError(
    'AI_BAD_RESPONSE',
    'DeepSeekから不正な応答が返りました',
    502,
    true,
  );
}

function timeoutSignal(timeoutMs: number): {
  signal: AbortSignal;
  abort: () => void;
  clear: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    abort: () => controller.abort(),
    clear: () => clearTimeout(timer),
  };
}

export async function chatCompletion(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<AiResult> {
  const config = getDeepSeekConfig();
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    const { signal, clear } = timeoutSignal(config.timeoutMs);
    const startedAt = Date.now();
    try {
      const response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          stream: false,
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 2048,
          ...thinkingRequestOptions(options),
        }),
        signal,
      });
      clear();

      if (!response.ok) {
        throw await httpError(response);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: {
          prompt_tokens?: unknown;
          completion_tokens?: unknown;
        };
      };
      const text = data.choices?.[0]?.message?.content;
      if (typeof text !== 'string') {
        throw new AiError(
          'AI_BAD_RESPONSE',
          'DeepSeekの応答形式が正しくありません',
          502,
          true,
        );
      }

      return {
        text,
        usage: {
          promptTokens:
            typeof data.usage?.prompt_tokens === 'number'
              ? data.usage.prompt_tokens
              : 0,
          completionTokens:
            typeof data.usage?.completion_tokens === 'number'
              ? data.usage.completion_tokens
              : 0,
          latencyMs: Date.now() - startedAt,
        },
      };
    } catch (error) {
      clear();
      lastError = error;

      const isTimeout =
        (error instanceof DOMException && error.name === 'AbortError') ||
        (error instanceof Error && error.name === 'AbortError');

      if (isTimeout) {
        if (attempt < config.maxRetries) continue;
        throw new AiError(
          'AI_TIMEOUT',
          'DeepSeekの応答がタイムアウトしました',
          504,
          true,
        );
      }

      if (error instanceof AiError) {
        if (error.code === 'AI_RATE_LIMITED' && attempt < config.maxRetries) {
          // 429は自動再試行しない方針。ここでは再試行しない。
          throw error;
        }
        throw error;
      }

      if (attempt < config.maxRetries) {
        // ネットワークエラーはタイムアウト相当として1回だけ再試行する
        continue;
      }
      throw new AiError(
        'AI_UNAVAILABLE',
        'DeepSeekに接続できませんでした',
        503,
        true,
      );
    }
  }

  if (lastError instanceof AiError) throw lastError;
  throw new AiError(
    'AI_UNAVAILABLE',
    'DeepSeekに接続できませんでした',
    503,
    true,
  );
}

export type StreamChunk = {
  delta?: string;
  reasoning?: string;
  usage?: Omit<AiUsage, 'latencyMs'>;
};

export async function* streamChatCompletion(
  messages: ChatMessage[],
  options: StreamChatOptions = {},
): AsyncGenerator<StreamChunk> {
  const config = getDeepSeekConfig();
  const { signal, abort, clear } = timeoutSignal(config.timeoutMs);
  const onExternalAbort = () => abort();
  if (options.signal) {
    if (options.signal.aborted) {
      abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const thinking = thinkingRequestOptions(options);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: true,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 2048,
        ...thinking,
        ...(Object.keys(thinking).length > 0
          ? { stream_options: { include_usage: true } }
          : {}),
      }),
      signal,
    });

    if (!response.ok) {
      throw await httpError(response);
    }
    if (!response.body) {
      throw new AiError(
        'AI_BAD_RESPONSE',
        'DeepSeekのストリームが空です',
        502,
        true,
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          const line = buffer.slice(0, newline).replace(/\r$/, '').trim();
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf('\n');
          if (!line.startsWith('data:')) continue;

          const payload = line.slice(5).trim();
          if (payload === '[DONE]') return;
          if (!payload) continue;

          let json: {
            choices?: Array<{
              delta?: { content?: unknown; reasoning_content?: unknown };
            }>;
            usage?: {
              prompt_tokens?: unknown;
              completion_tokens?: unknown;
            };
          };
          try {
            json = JSON.parse(payload) as typeof json;
          } catch {
            throw new AiError(
              'AI_BAD_RESPONSE',
              'DeepSeekのストリーム形式が正しくありません',
              502,
              true,
            );
          }

          const delta = json.choices?.[0]?.delta?.content;
          const reasoning = json.choices?.[0]?.delta?.reasoning_content;
          const chunk: StreamChunk = {};
          if (typeof delta === 'string' && delta.length > 0) {
            chunk.delta = delta;
          }
          if (typeof reasoning === 'string' && reasoning.length > 0) {
            chunk.reasoning = reasoning;
          }
          if (chunk.delta !== undefined || chunk.reasoning !== undefined) {
            yield chunk;
          }
          if (json.usage) {
            yield {
              usage: {
                promptTokens:
                  typeof json.usage.prompt_tokens === 'number'
                    ? json.usage.prompt_tokens
                    : 0,
                completionTokens:
                  typeof json.usage.completion_tokens === 'number'
                    ? json.usage.completion_tokens
                    : 0,
              },
            };
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    if (error instanceof AiError) throw error;
    const isTimeout =
      (error instanceof DOMException && error.name === 'AbortError') ||
      (error instanceof Error && error.name === 'AbortError');
    if (isTimeout) {
      throw new AiError(
        'AI_TIMEOUT',
        'DeepSeekの応答がタイムアウトしました',
        504,
        true,
      );
    }
    throw new AiError(
      'AI_UNAVAILABLE',
      'DeepSeekに接続できませんでした',
      503,
      true,
    );
  } finally {
    options.signal?.removeEventListener('abort', onExternalAbort);
    clear();
  }
}
