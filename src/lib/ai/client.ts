import type { AiResult, AiUsage, ChatMessage } from './types';
import {
  getProviderConnection,
  getResolvedAiConnection,
} from './api-key-store';
import {
  cleanEnvValue,
  detectProviderFromEnv,
  getAiProviderPreset,
  getEnvConfigForProvider,
  normalizeBaseUrl,
  type AiProviderId,
} from './providers';
import {
  ANTHROPIC_VERSION,
  buildAnthropicRequestBody,
  parseAnthropicResponse,
  parseAnthropicSseEvent,
} from './anthropic';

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

export type ResolvedAiConfig = {
  provider: AiProviderId;
  providerName: string;
  protocol: 'openai_compatible' | 'anthropic';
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

export type StreamChunk = {
  delta?: string;
  reasoning?: string;
  usage?: Omit<AiUsage, 'latencyMs'>;
};

export type AiProviderLabel = AiProviderId;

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

function isOpenAiReasoningModel(provider: AiProviderId, model: string): boolean {
  return provider === 'openai' && /^(o\d|gpt-5)/i.test(model.trim());
}

function buildOpenAiCompatibleBody(
  config: ResolvedAiConfig,
  messages: ChatMessage[],
  options: ChatOptions,
  stream: boolean,
): Record<string, unknown> {
  const preset = getAiProviderPreset(config.provider);
  const reasoningOpenAi = isOpenAiReasoningModel(config.provider, config.model);
  const thinking = preset.supportsThinking ? thinkingRequestOptions(options) : {};
  const maxTokens = options.maxTokens ?? 2048;

  return {
    model: config.model,
    messages,
    stream,
    ...(!reasoningOpenAi
      ? { temperature: options.temperature ?? 0.3 }
      : {}),
    ...(preset.usesMaxCompletionTokens
      ? { max_completion_tokens: maxTokens }
      : { max_tokens: maxTokens }),
    ...thinking,
    ...(stream && preset.supportsStreamIncludeUsage
      ? { stream_options: { include_usage: true } }
      : {}),
  };
}

function resolveActiveProviderId(): AiProviderId {
  const connection = getResolvedAiConnection();
  if (connection.source === 'db') return connection.provider;
  return detectProviderFromEnv();
}

function resolveProviderRuntimeValues(providerId: AiProviderId): {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  configured: boolean;
} {
  const preset = getAiProviderPreset(providerId);
  const env = getEnvConfigForProvider(providerId);
  const stored = getProviderConnection(providerId);

  const apiKey =
    (stored.source === 'db' ? stored.apiKey : undefined) ?? env.apiKey;
  const baseUrl = normalizeBaseUrl(env.baseUrl || preset.defaultBaseUrl);
  const model =
    (stored.source === 'db' ? stored.model : undefined) ||
    env.model ||
    preset.defaultModel;
  const configured = Boolean(
    baseUrl && model && (!preset.requiresApiKey || apiKey),
  );

  return { apiKey, baseUrl, model, configured };
}

export function isAiConfigured(): boolean {
  const providerId = resolveActiveProviderId();
  return resolveProviderRuntimeValues(providerId).configured;
}

export function getAiProviderLabel(): AiProviderLabel {
  return resolveActiveProviderId();
}

export function getActiveAiModel(): string {
  const providerId = resolveActiveProviderId();
  return resolveProviderRuntimeValues(providerId).model || 'deepseek-chat';
}

export function getActiveAiConfig(): ResolvedAiConfig {
  const providerId = resolveActiveProviderId();
  const preset = getAiProviderPreset(providerId);
  const resolved = resolveProviderRuntimeValues(providerId);

  if (preset.requiresApiKey && !resolved.apiKey) {
    throw new AiError(
      'AI_NOT_CONFIGURED',
      `${preset.name}のAPIキーが設定されていません`,
      503,
      false,
    );
  }
  if (!resolved.baseUrl) {
    throw new AiError(
      'AI_NOT_CONFIGURED',
      `${preset.name}のBase URLが設定されていません`,
      503,
      false,
    );
  }
  if (!resolved.model) {
    throw new AiError(
      'AI_NOT_CONFIGURED',
      `${preset.name}のモデル名が設定されていません`,
      503,
      false,
    );
  }

  const timeoutRaw =
    cleanEnvValue(process.env.AI_TIMEOUT_MS) ??
    cleanEnvValue(process.env.DEEPSEEK_TIMEOUT_MS);
  const retriesRaw =
    cleanEnvValue(process.env.AI_MAX_RETRIES) ??
    cleanEnvValue(process.env.DEEPSEEK_MAX_RETRIES);

  const timeoutMs = Number(timeoutRaw ?? 30000);
  const maxRetries = Number(retriesRaw ?? 1);

  return {
    provider: providerId,
    providerName: preset.name,
    protocol: preset.protocol,
    apiKey: resolved.apiKey ?? '',
    baseUrl: resolved.baseUrl,
    model: resolved.model,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
    maxRetries:
      Number.isInteger(maxRetries) && maxRetries >= 0
        ? Math.min(maxRetries, 3)
        : 1,
  };
}

async function extractErrorDetail(response: Response): Promise<string | null> {
  try {
    const text = await response.text();
    if (!text) return null;
    const json = JSON.parse(text) as {
      error?: { message?: unknown } | unknown;
      message?: unknown;
    };
    const msg =
      typeof json?.error === 'object' && json.error !== null
        ? (json.error as { message?: unknown }).message
        : json?.message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg.trim().slice(0, 140);
    }
  } catch {
    // JSON でない場合は無視
  }
  return null;
}

async function httpError(
  response: Response,
  providerName: string,
): Promise<AiError> {
  if (response.status === 401 || response.status === 403) {
    return new AiError(
      'AI_AUTH_ERROR',
      `${providerName}の認証に失敗しました。接続設定を確認してください`,
      502,
      false,
    );
  }
  if (response.status === 402) {
    return new AiError(
      'AI_QUOTA_EXCEEDED',
      `${providerName}の残高または利用枠が不足しています`,
      503,
      false,
    );
  }
  if (response.status === 429) {
    return new AiError(
      'AI_RATE_LIMITED',
      `${providerName}のレート制限に達しました。少し待って再試行してください`,
      429,
      true,
    );
  }
  if (response.status >= 500) {
    return new AiError(
      'AI_UNAVAILABLE',
      `${providerName}が一時的に利用できません`,
      503,
      true,
    );
  }
  const detail = await extractErrorDetail(response);
  return new AiError(
    'AI_BAD_RESPONSE',
    detail
      ? `${providerName}エラー（HTTP ${response.status}）: ${detail}`
      : `${providerName}から不正な応答が返りました`,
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

function buildRequestParams(
  config: ResolvedAiConfig,
  messages: ChatMessage[],
  options: ChatOptions,
  stream: boolean,
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  if (config.protocol === 'anthropic') {
    return {
      url: `${config.baseUrl}/messages`,
      headers: {
        'x-api-key': config.apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'Content-Type': 'application/json',
      },
      body: buildAnthropicRequestBody(config.model, messages, {
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        stream,
      }),
    };
  }

  return {
    url: `${config.baseUrl}/chat/completions`,
    headers: {
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      'Content-Type': 'application/json',
    },
    body: buildOpenAiCompatibleBody(config, messages, options, stream),
  };
}

export async function chatCompletion(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<AiResult> {
  const config = getActiveAiConfig();
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    const { signal, clear } = timeoutSignal(config.timeoutMs);
    const startedAt = Date.now();
    try {
      const req = buildRequestParams(config, messages, options, false);
      const response = await fetch(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal,
      });
      clear();

      if (!response.ok) {
        throw await httpError(response, config.providerName);
      }

      const raw = await response.json();
      const latencyMs = Date.now() - startedAt;

      if (config.protocol === 'anthropic') {
        const parsed = parseAnthropicResponse(raw, latencyMs);
        if (!parsed) {
          throw new AiError(
            'AI_BAD_RESPONSE',
            `${config.providerName}の応答形式が正しくありません`,
            502,
            true,
          );
        }
        return parsed;
      }

      const data = raw as {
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
          `${config.providerName}の応答形式が正しくありません`,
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
          latencyMs,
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
          `${config.providerName}の応答がタイムアウトしました`,
          504,
          true,
        );
      }

      if (error instanceof AiError) {
        if (error.code === 'AI_RATE_LIMITED' && attempt < config.maxRetries) {
          // 429は自動再試行しない方針
          throw error;
        }
        throw error;
      }

      if (attempt < config.maxRetries) {
        continue;
      }
      throw new AiError(
        'AI_UNAVAILABLE',
        `${config.providerName}に接続できませんでした`,
        503,
        true,
      );
    }
  }

  if (lastError instanceof AiError) throw lastError;
  throw new AiError(
    'AI_UNAVAILABLE',
    `${config.providerName}に接続できませんでした`,
    503,
    true,
  );
}

export async function* streamChatCompletion(
  messages: ChatMessage[],
  options: StreamChatOptions = {},
): AsyncGenerator<StreamChunk> {
  const config = getActiveAiConfig();
  const { signal, abort, clear } = timeoutSignal(config.timeoutMs);
  const onExternalAbort = () => abort();
  if (options.signal) {
    if (options.signal.aborted) {
      abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    const req = buildRequestParams(config, messages, options, true);
    const response = await fetch(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal,
    });

    if (!response.ok) {
      throw await httpError(response, config.providerName);
    }
    if (!response.body) {
      throw new AiError(
        'AI_BAD_RESPONSE',
        `${config.providerName}のストリームが空です`,
        502,
        true,
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = '';
    const anthropicState = { inputTokens: 0, outputTokens: 0 };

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

          if (!line) {
            currentEvent = '';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith('data:')) continue;

          const payload = line.slice(5).trim();
          if (payload === '[DONE]') return;
          if (!payload) continue;

          if (config.protocol === 'anthropic') {
            const eventResult = parseAnthropicSseEvent(
              currentEvent,
              payload,
              anthropicState,
            );
            if (eventResult.errorMessage) {
              throw new AiError(
                'AI_BAD_RESPONSE',
                eventResult.errorMessage === 'INVALID_JSON'
                  ? `${config.providerName}のストリーム形式が正しくありません`
                  : eventResult.errorMessage,
                502,
                true,
              );
            }
            if (eventResult.chunk) {
              yield eventResult.chunk;
            }
            if (eventResult.done) return;
            continue;
          }

          let json: {
            choices?: Array<{
              delta?: {
                content?: unknown;
                reasoning_content?: unknown;
                reasoning?: unknown;
              };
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
              `${config.providerName}のストリーム形式が正しくありません`,
              502,
              true,
            );
          }

          const deltaObj = json.choices?.[0]?.delta;
          const delta = deltaObj?.content;
          const reasoning = deltaObj?.reasoning_content ?? deltaObj?.reasoning;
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
        `${config.providerName}の応答がタイムアウトしました`,
        504,
        true,
      );
    }
    throw new AiError(
      'AI_UNAVAILABLE',
      `${config.providerName}に接続できませんでした`,
      503,
      true,
    );
  } finally {
    options.signal?.removeEventListener('abort', onExternalAbort);
    clear();
  }
}
