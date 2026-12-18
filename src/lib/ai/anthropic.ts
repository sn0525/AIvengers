import type { AiResult, AiUsage, ChatMessage } from './types';

export const ANTHROPIC_VERSION = '2023-06-01';

export type AnthropicMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export function splitAnthropicMessages(messages: ChatMessage[]): {
  system?: string;
  messages: AnthropicMessage[];
} {
  const systemParts: string[] = [];
  const conversation: AnthropicMessage[] = [];

  for (const message of messages) {
    if (message.role === 'system') {
      if (message.content.trim()) systemParts.push(message.content);
      continue;
    }

    const last = conversation[conversation.length - 1];
    if (last && last.role === message.role) {
      last.content = `${last.content}\n\n${message.content}`;
    } else {
      conversation.push({ role: message.role, content: message.content });
    }
  }

  return {
    ...(systemParts.length > 0 ? { system: systemParts.join('\n\n') } : {}),
    messages: conversation,
  };
}

export function buildAnthropicRequestBody(
  model: string,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; stream: boolean },
): Record<string, unknown> {
  const converted = splitAnthropicMessages(messages);
  return {
    model,
    messages: converted.messages,
    ...(converted.system ? { system: converted.system } : {}),
    max_tokens: options.maxTokens ?? 2048,
    temperature: options.temperature ?? 0.3,
    stream: options.stream,
  };
}

export function parseAnthropicResponse(
  data: unknown,
  latencyMs: number,
): AiResult | null {
  if (typeof data !== 'object' || data === null) return null;
  const record = data as {
    content?: Array<{ type?: unknown; text?: unknown }>;
    usage?: { input_tokens?: unknown; output_tokens?: unknown };
  };
  if (!Array.isArray(record.content)) return null;

  const text = record.content
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('');

  if (!text && record.content.length === 0) return null;

  return {
    text,
    usage: {
      promptTokens:
        typeof record.usage?.input_tokens === 'number'
          ? record.usage.input_tokens
          : 0,
      completionTokens:
        typeof record.usage?.output_tokens === 'number'
          ? record.usage.output_tokens
          : 0,
      latencyMs,
    },
  };
}

export type AnthropicStreamChunk = {
  delta?: string;
  reasoning?: string;
  usage?: Omit<AiUsage, 'latencyMs'>;
};

export function parseAnthropicSseEvent(
  eventType: string,
  payload: string,
  state: { inputTokens: number; outputTokens: number },
): {
  chunk?: AnthropicStreamChunk;
  done?: boolean;
  errorMessage?: string;
} {
  let json: {
    type?: unknown;
    message?: { usage?: { input_tokens?: unknown } };
    delta?: { type?: unknown; text?: unknown; thinking?: unknown };
    usage?: { output_tokens?: unknown };
    error?: { message?: unknown };
  };
  try {
    json = JSON.parse(payload) as typeof json;
  } catch {
    return { errorMessage: 'INVALID_JSON' };
  }

  const kind = typeof json.type === 'string' ? json.type : eventType;

  if (kind === 'error') {
    const message =
      typeof json.error?.message === 'string'
        ? json.error.message
        : 'Anthropic API エラーが発生しました';
    return { errorMessage: message };
  }

  if (kind === 'message_start') {
    const input = json.message?.usage?.input_tokens;
    if (typeof input === 'number') {
      state.inputTokens = input;
    }
    return {};
  }

  if (kind === 'content_block_delta') {
    if (
      json.delta?.type === 'text_delta' &&
      typeof json.delta.text === 'string' &&
      json.delta.text.length > 0
    ) {
      return { chunk: { delta: json.delta.text } };
    }
    if (
      json.delta?.type === 'thinking_delta' &&
      typeof json.delta.thinking === 'string' &&
      json.delta.thinking.length > 0
    ) {
      return { chunk: { reasoning: json.delta.thinking } };
    }
    return {};
  }

  if (kind === 'message_delta') {
    const output = json.usage?.output_tokens;
    if (typeof output === 'number') {
      state.outputTokens = output;
    }
    return {
      chunk: {
        usage: {
          promptTokens: state.inputTokens,
          completionTokens: state.outputTokens,
        },
      },
    };
  }

  if (kind === 'message_stop') {
    return { done: true };
  }

  return {};
}
