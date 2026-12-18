import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_PROVIDERS,
  detectEnvProvider,
  getAiProvider,
  isAiProviderId,
} from './providers';

beforeEach(() => {
  vi.stubEnv('AI_PROVIDER', '');
  vi.stubEnv('DEEPSEEK_BASE_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('AI providers', () => {
  it('lists DeepSeek, Gemini, and OpenAI-compatible providers', () => {
    expect(AI_PROVIDERS.map((provider) => provider.id)).toEqual([
      'deepseek',
      'gemini',
      'openai_compatible',
    ]);
    expect(getAiProvider('gemini').label).toBe('Google Gemini');
    expect(isAiProviderId('openai_compatible')).toBe(true);
    expect(isAiProviderId('unknown')).toBe(false);
  });

  it('detects the provider from AI_PROVIDER', () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    expect(detectEnvProvider()).toBe('gemini');
    vi.stubEnv('AI_PROVIDER', 'openai');
    expect(detectEnvProvider()).toBe('openai_compatible');
  });

  it('detects Gemini and OpenAI-compatible providers from the legacy base URL', () => {
    vi.stubEnv(
      'DEEPSEEK_BASE_URL',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    );
    expect(detectEnvProvider()).toBe('gemini');
    vi.stubEnv('DEEPSEEK_BASE_URL', 'https://openrouter.ai/api/v1');
    expect(detectEnvProvider()).toBe('openai_compatible');
    vi.stubEnv('DEEPSEEK_BASE_URL', 'https://api.deepseek.com/v1');
    expect(detectEnvProvider()).toBe('deepseek');
  });
});
