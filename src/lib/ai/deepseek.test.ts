import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chatCompletion,
  getAiProviderLabel,
  isDeepSeekConfigured,
  streamChatCompletion,
} from './deepseek';

const messages = [{ role: 'user' as const, content: 'こんにちは' }];

beforeEach(() => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
  vi.stubEnv('DEEPSEEK_BASE_URL', 'https://api.deepseek.com/v1');
  vi.stubEnv('DEEPSEEK_MODEL', 'deepseek-chat');
  vi.stubEnv('DEEPSEEK_TIMEOUT_MS', '5000');
  vi.stubEnv('DEEPSEEK_MAX_RETRIES', '0');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('deepseek', () => {
  it('detects whether the API key is configured', () => {
    expect(isDeepSeekConfigured()).toBe(true);
    vi.stubEnv('DEEPSEEK_API_KEY', '');
    expect(isDeepSeekConfigured()).toBe(false);
    vi.stubEnv('DEEPSEEK_API_KEY', 'your_api_key_here');
    expect(isDeepSeekConfigured()).toBe(false);
  });

  it('detects the provider label from AI_PROVIDER or the base URL', () => {
    expect(getAiProviderLabel()).toBe('deepseek');
    vi.stubEnv(
      'DEEPSEEK_BASE_URL',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    );
    expect(getAiProviderLabel()).toBe('gemini');
    vi.stubEnv('AI_PROVIDER', 'openai_compatible');
    expect(getAiProviderLabel()).toBe('openai_compatible');
  });

  it('returns text and usage on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'こんにちは！' } }],
          usage: { prompt_tokens: 10, completion_tokens: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await chatCompletion(messages);
    expect(result.text).toBe('こんにちは！');
    expect(result.usage.promptTokens).toBe(10);
    expect(result.usage.completionTokens).toBe(2);
    expect(result.usage.latencyMs).toBeGreaterThanOrEqual(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps 401 to AI_AUTH_ERROR', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 401 })),
    );
    await expect(chatCompletion(messages)).rejects.toMatchObject({
      code: 'AI_AUTH_ERROR',
      httpStatus: 502,
      retryable: false,
    });
  });

  it('maps 429 to AI_RATE_LIMITED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 429 })),
    );
    await expect(chatCompletion(messages)).rejects.toMatchObject({
      code: 'AI_RATE_LIMITED',
      httpStatus: 429,
      retryable: true,
    });
  });

  it('maps invalid JSON to AI_BAD_RESPONSE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ choices: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(chatCompletion(messages)).rejects.toMatchObject({
      code: 'AI_BAD_RESPONSE',
    });
  });

  it('streams deltas and usage', async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":"こん"}}]}\n\n',
          ),
        );
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":"にちは"}}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n',
          ),
        );
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(body, { status: 200 })),
    );

    const chunks = [];
    for await (const chunk of streamChatCompletion(messages)) {
      chunks.push(chunk);
    }

    expect(chunks.map((c) => c.delta).filter(Boolean).join('')).toBe(
      'こんにちは',
    );
    expect(chunks.find((c) => c.usage)?.usage).toEqual({
      promptTokens: 5,
      completionTokens: 2,
    });
  });
});
