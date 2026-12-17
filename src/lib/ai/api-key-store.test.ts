import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getProviderConnection,
  getResolvedAiConnection,
  isValidModelId,
} from './api-key-store';

const ENV_NAMES = [
  'AI_PROVIDER',
  'AI_MODEL',
  'DEEPSEEK_API_KEY',
  'DEEPSEEK_BASE_URL',
  'DEEPSEEK_MODEL',
  'GEMINI_API_KEY',
  'GEMINI_BASE_URL',
  'GEMINI_MODEL',
  'OPENAI_API_KEY',
  'OPENAI_BASE_URL',
  'OPENAI_MODEL',
];

beforeEach(() => {
  for (const name of ENV_NAMES) vi.stubEnv(name, '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('resolved AI connection', () => {
  it('uses DeepSeek settings as the default', () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'test-deepseek-key');
    vi.stubEnv('DEEPSEEK_MODEL', 'deepseek-flash');
    const connection = getResolvedAiConnection();
    expect(connection.provider).toBe('deepseek');
    expect(connection.apiKey).toBe('test-deepseek-key');
    expect(connection.model).toBe('deepseek-flash');
    expect(connection.baseUrl).toBe('https://api.deepseek.com/v1');
    expect(connection.source).toBe('env');
  });

  it('supports Gemini through provider-specific environment variables', () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-pro');
    const connection = getProviderConnection('gemini');
    expect(connection.providerLabel).toBe('Google Gemini');
    expect(connection.apiKey).toBe('test-gemini-key');
    expect(connection.model).toBe('gemini-2.5-pro');
    expect(connection.baseUrl).toContain('generativelanguage.googleapis.com');
  });

  it('keeps the legacy Gemini environment setup working', () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'legacy-gemini-key');
    vi.stubEnv(
      'DEEPSEEK_BASE_URL',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    );
    vi.stubEnv('DEEPSEEK_MODEL', 'gemini-2.5-flash');
    const connection = getResolvedAiConnection();
    expect(connection.provider).toBe('gemini');
    expect(connection.apiKey).toBe('legacy-gemini-key');
    expect(connection.model).toBe('gemini-2.5-flash');
    expect(connection.baseUrl).toContain('generativelanguage.googleapis.com');
  });

  it('validates model names', () => {
    expect(isValidModelId('deepseek-v4-pro')).toBe(true);
    expect(isValidModelId('')).toBe(false);
    expect(isValidModelId('bad model')).toBe(false);
  });
});
