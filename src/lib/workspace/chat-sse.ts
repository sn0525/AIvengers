import type { ChatUsage } from './chat-types';

export type ChatSseRunData = {
  runId: string;
  mode: string;
  agentCount: number;
  model: string;
};

export type ChatSseTextData = {
  expertId: string;
  text: string;
};

export type ChatSseDoneData = {
  runId: string;
  messageId: string;
  usage: ChatUsage;
  costUsd: number | null;
  coverage: null;
};

export type ChatSseErrorData = {
  code: string;
  message: string;
};

export type ChatSseAgentData = {
  expertId: string;
  ordinal: number;
  status: 'start' | 'done' | 'failed' | 'skipped';
};

export type ChatSseAgentEndData = {
  expertId: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
};

export type ChatSseEvent =
  | { event: 'run'; data: ChatSseRunData }
  | { event: 'agent'; data: ChatSseAgentData }
  | { event: 'agent_end'; data: ChatSseAgentEndData }
  | { event: 'reasoning' | 'delta'; data: ChatSseTextData }
  | { event: 'done'; data: ChatSseDoneData }
  | { event: 'error'; data: ChatSseErrorData };

export type RawSseEvent = {
  event: string;
  data: string;
};

export function encodeSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * SSE のバッファを、完成したイベントと未完成の残りに分割する。
 * サーバー側は 1 イベント 1 行の JSON を data に書く。
 */
export function parseSseBuffer(buffer: string): {
  events: RawSseEvent[];
  rest: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: RawSseEvent[] = [];

  for (const part of parts) {
    let event = 'message';
    const dataLines: string[] = [];
    for (const rawLine of part.split('\n')) {
      const line = rawLine.replace(/\r$/, '');
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
    }
    if (dataLines.length > 0) {
      events.push({ event, data: dataLines.join('\n') });
    }
  }

  return { events, rest };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toChatSseEvent(
  event: string,
  payload: unknown,
): ChatSseEvent | null {
  if (!isRecord(payload)) return null;

  switch (event) {
    case 'run': {
      if (
        !isString(payload.runId) ||
        !isString(payload.mode) ||
        !isNumber(payload.agentCount) ||
        !isString(payload.model)
      ) {
        return null;
      }
      return {
        event: 'run',
        data: {
          runId: payload.runId,
          mode: payload.mode,
          agentCount: payload.agentCount,
          model: payload.model,
        },
      };
    }
    case 'agent': {
      if (
        !isString(payload.expertId) ||
        !isNumber(payload.ordinal) ||
        !(
          payload.status === 'start' ||
          payload.status === 'done' ||
          payload.status === 'failed' ||
          payload.status === 'skipped'
        )
      ) {
        return null;
      }
      return {
        event: 'agent',
        data: {
          expertId: payload.expertId,
          ordinal: payload.ordinal,
          status: payload.status,
        },
      };
    }
    case 'agent_end': {
      if (
        !isString(payload.expertId) ||
        !isNumber(payload.tokensIn) ||
        !isNumber(payload.tokensOut) ||
        !isNumber(payload.latencyMs)
      ) {
        return null;
      }
      return {
        event: 'agent_end',
        data: {
          expertId: payload.expertId,
          tokensIn: payload.tokensIn,
          tokensOut: payload.tokensOut,
          latencyMs: payload.latencyMs,
        },
      };
    }
    case 'reasoning':
    case 'delta': {
      if (!isString(payload.expertId) || !isString(payload.text)) {
        return null;
      }
      return {
        event,
        data: { expertId: payload.expertId, text: payload.text },
      };
    }
    case 'done': {
      if (
        !isString(payload.runId) ||
        !isString(payload.messageId) ||
        !isRecord(payload.usage) ||
        !isNumber(payload.usage.promptTokens) ||
        !isNumber(payload.usage.completionTokens) ||
        !isNumber(payload.usage.latencyMs)
      ) {
        return null;
      }
      return {
        event: 'done',
        data: {
          runId: payload.runId,
          messageId: payload.messageId,
          usage: {
            promptTokens: payload.usage.promptTokens,
            completionTokens: payload.usage.completionTokens,
            latencyMs: payload.usage.latencyMs,
          },
          costUsd: isNumber(payload.costUsd) ? payload.costUsd : null,
          coverage: null,
        },
      };
    }
    case 'error': {
      if (!isString(payload.code) || !isString(payload.message)) {
        return null;
      }
      return {
        event: 'error',
        data: { code: payload.code, message: payload.message },
      };
    }
    default:
      return null;
  }
}

export function parseChatSseBuffer(buffer: string): {
  events: ChatSseEvent[];
  rest: string;
} {
  const { events: rawEvents, rest } = parseSseBuffer(buffer);
  const events: ChatSseEvent[] = [];

  for (const rawEvent of rawEvents) {
    let payload: unknown;
    try {
      payload = JSON.parse(rawEvent.data) as unknown;
    } catch {
      continue;
    }
    const event = toChatSseEvent(rawEvent.event, payload);
    if (event) {
      events.push(event);
    }
  }

  return { events, rest };
}
