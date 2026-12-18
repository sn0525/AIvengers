import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chatCompletion,
  getActiveAiConfig,
  getAiProviderLabel,
  isAiConfigured,
  streamChatCompletion,
} from './client';
import { detectProviderFromEnv } from './providers';

const messages = [
  { role: 'system' as const, content: 'あなたは設計支援 AI です' },
  { role: 'user' as const, content: 'こんにちは' },
];

beforeEach(() => {
  vi.stubEnv('AI_PROVIDER', '');
  vi.stubEnv('DEEPSEEK_API_KEY', '');
  vi.stubEnv('DEEPSEEK_BASE_URL', '');
  vi.stubEnv('DEEPSEEK_MODEL', '');
  vi.stubEnv('OPENAI_API_KEY', '');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('OPENROUTER_API_KEY', '');
  vi.stubEnv('GROQ_API_KEY', '');
  vi.stubEnv('OLLAMA_BASE_URL', '');
  vi.stubEnv('OLLAMA_MODEL', '');
  vi.stubEnv('AI_TIMEOUT_MS', '5000');
  vi.stubEnv('AI_MAX_RETRIES', '0');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('multi-provider ai client', () => {
  it('detects provider from env keys and AI_PROVIDER', () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-1234567890abcdef');
    expect(detectProviderFromEnv()).toBe('openai');
    expect(getAiProviderLabel()).toBe('openai');
    expect(isAiConfigured()).toBe(true);

    vi.stubEnv('AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-1234567890abcdef');
    expect(getAiProviderLabel()).toBe('anthropic');
    expect(getActiveAiConfig()).toMatchObject({
      provider: 'anthropic',
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
    });
  });

  it('supports Ollama without requiring an API key', () => {
    vi.stubEnv('AI_PROVIDER', 'ollama');
    expect(isAiConfigured()).toBe(true);
    const config = getActiveAiConfig();
    expect(config).toMatchObject({
      provider: 'ollama',
      apiKey: '',
      baseUrl: 'http://localhost:11434/v1',
      model: 'qwen2.5:14b',
    });
  });

  it('uses max_completion_tokens and omits thinking options for OpenAI', async () => {
    vi.stubEnv('AI_PROVIDER', 'openai');
    vi.stubEnv('OPENAI_API_KEY', 'sk-proj-1234567890abcdef');
    vi.stubEnv('OPENAI_MODEL', 'o4-mini');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OK' } }],
          usage: { prompt_tokens: 8, completion_tokens: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await chatCompletion(messages, {
      thinking: true,
      reasoningEffort: 'high',
      maxTokens: 1024,
    });
    expect(result.text).toBe('OK');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.max_completion_tokens).toBe(1024);
    expect(body.max_tokens).toBeUndefined();
    expect(body.thinking).toBeUndefined();
    expect(body.temperature).toBeUndefined();
  });

  it('calls Anthropic Messages API and parses non-streaming response', async () => {
    vi.stubEnv('AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-1234567890abcdef');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Claude からの回答' }],
          usage: { input_tokens: 12, output_tokens: 4 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await chatCompletion(messages);
    expect(result.text).toBe('Claude からの回答');
    expect(result.usage.promptTokens).toBe(12);
    expect(result.usage.completionTokens).toBe(4);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant-1234567890abcdef');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.system).toBe('あなたは設計支援 AI です');
    expect(body.messages).toEqual([{ role: 'user', content: 'こんにちは' }]);
  });

  it('streams Anthropic SSE text and usage events', async () => {
    vi.stubEnv('AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-1234567890abcdef');

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":15}}}\n\n',
          ),
        );
        controller.enqueue(
          encoder.encode(
            'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"こん"}}\n\n',
          ),
        );
        controller.enqueue(
          encoder.encode(
            'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"にちは"}}\n\n',
          ),
        );
        controller.enqueue(
          encoder.encode(
            'event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":3}}\n\n',
          ),
        );
        controller.enqueue(
          encoder.encode(
            'event: message_stop\ndata: {"type":"message_stop"}\n\n',
          ),
        );
        controller.close();
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(stream, { status: 200 })),
    );

    const chunks = [];
    for await (const chunk of streamChatCompletion(messages)) {
      chunks.push(chunk);
    }

    expect(chunks.map((c) => c.delta).filter(Boolean).join('')).toBe(
      'こんにちは',
    );
    expect(chunks.find((c) => c.usage)?.usage).toEqual({
      promptTokens: 15,
      completionTokens: 3,
    });
  });

  it('does not send Authorization header when Ollama apiKey is empty', async () => {
    vi.stubEnv('AI_PROVIDER', 'ollama');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'ローカル応答' } }],
          usage: { prompt_tokens: 5, completion_tokens: 3 },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await chatCompletion(messages, { thinking: true });
    expect(result.text).toBe('ローカル応答');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.thinking).toBeUndefined();
  });
});
