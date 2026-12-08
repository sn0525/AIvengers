import { describe, expect, it } from 'vitest';
import {
  encodeSseEvent,
  parseChatSseBuffer,
  parseSseBuffer,
} from './chat-sse';

const runData = {
  runId: 'run-1',
  mode: 'expert',
  agentCount: 1,
  model: 'deepseek-flash',
};

const doneData = {
  runId: 'run-1',
  messageId: 'message-1',
  usage: { promptTokens: 10, completionTokens: 5, latencyMs: 1200 },
  costUsd: null,
  coverage: null,
};

describe('chat-sse', () => {
  it('encodes and parses run / reasoning / delta / done / error events', () => {
    const buffer = [
      encodeSseEvent('run', runData),
      encodeSseEvent('reasoning', {
        expertId: 'architect',
        text: '考える',
      }),
      encodeSseEvent('delta', { expertId: 'architect', text: '回答' }),
      encodeSseEvent('done', doneData),
      encodeSseEvent('error', {
        code: 'AI_RATE_LIMITED',
        message: 'レート制限',
      }),
    ].join('');

    const { events, rest } = parseChatSseBuffer(buffer);

    expect(rest).toBe('');
    expect(events.map((event) => event.event)).toEqual([
      'run',
      'reasoning',
      'delta',
      'done',
      'error',
    ]);
    expect(events[0]).toEqual({ event: 'run', data: runData });
    expect(events[1]).toEqual({
      event: 'reasoning',
      data: { expertId: 'architect', text: '考える' },
    });
    expect(events[2]).toEqual({
      event: 'delta',
      data: { expertId: 'architect', text: '回答' },
    });
    expect(events[3]).toEqual({
      event: 'done',
      data: doneData,
    });
    expect(events[4]).toEqual({
      event: 'error',
      data: { code: 'AI_RATE_LIMITED', message: 'レート制限' },
    });
  });

  it('keeps an incomplete event in rest and parses it after the next chunk', () => {
    const first = parseChatSseBuffer(
      'event: delta\ndata: {"expertId":"architect","text":"あ"}\n\nevent: reasoning\ndata: {"expertId":"architect","text":"考',
    );

    expect(first.events).toHaveLength(1);
    expect(first.events[0]).toEqual({
      event: 'delta',
      data: { expertId: 'architect', text: 'あ' },
    });
    expect(first.rest).toContain('event: reasoning');

    const second = parseChatSseBuffer(
      `${first.rest}え"}\n\n`,
    );

    expect(second.events).toEqual([
      {
        event: 'reasoning',
        data: { expertId: 'architect', text: '考え' },
      },
    ]);
    expect(second.rest).toBe('');
  });

  it('parses CRLF and multi-line data', () => {
    const raw = parseSseBuffer(
      'event: delta\r\ndata: {"expertId":"architect",\r\ndata: "text":"改行"}\r\n\r\n',
    );

    expect(raw.events).toEqual([
      {
        event: 'delta',
        data: '{"expertId":"architect",\n"text":"改行"}',
      },
    ]);
    expect(raw.rest).toBe('');
  });

  it('ignores malformed JSON and unknown events', () => {
    const { events } = parseChatSseBuffer(
      'event: delta\ndata: {bad json}\n\nevent: ping\ndata: {}\n\n',
    );

    expect(events).toEqual([]);
  });
});
