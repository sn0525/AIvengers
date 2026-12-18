export const AI_PROVIDER_IDS = [
  'deepseek',
  'openai',
  'gemini',
  'anthropic',
  'openrouter',
  'groq',
  'ollama',
  'openai_compatible',
] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export type AiProtocol = 'openai_compatible' | 'anthropic';

export type AiProviderPreset = {
  id: AiProviderId;
  name: string;
  description: string;
  protocol: AiProtocol;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  requiresApiKey: boolean;
  keyPlaceholder: string;
  supportsThinking: boolean;
  supportsStreamIncludeUsage: boolean;
  usesMaxCompletionTokens: boolean;
};

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek 公式 API（V3 / Reasoner）',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    requiresApiKey: true,
    keyPlaceholder: 'sk-...',
    supportsThinking: true,
    supportsStreamIncludeUsage: true,
    usesMaxCompletionTokens: false,
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4.1 / GPT-4o / o3 / o4-mini 等',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'o4-mini', 'o3'],
    requiresApiKey: true,
    keyPlaceholder: 'sk-proj-...',
    supportsThinking: false,
    supportsStreamIncludeUsage: true,
    usesMaxCompletionTokens: true,
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'Gemini 2.5 Flash / Pro（OpenAI 互換エンドポイント）',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: [
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-2.5-flash-lite',
    ],
    requiresApiKey: true,
    keyPlaceholder: 'AIza...',
    supportsThinking: false,
    supportsStreamIncludeUsage: true,
    usesMaxCompletionTokens: false,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    description: 'Claude Sonnet / Haiku / Opus（Messages API）',
    protocol: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-5',
    suggestedModels: [
      'claude-sonnet-4-5',
      'claude-haiku-4-5',
      'claude-opus-4-5',
    ],
    requiresApiKey: true,
    keyPlaceholder: 'sk-ant-...',
    supportsThinking: false,
    supportsStreamIncludeUsage: false,
    usesMaxCompletionTokens: false,
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: '1 本のキーで Claude / Gemini / GPT / Llama 等を利用',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4.1-mini',
    suggestedModels: [
      'anthropic/claude-sonnet-4.5',
      'google/gemini-2.5-flash',
      'openai/gpt-4.1-mini',
      'deepseek/deepseek-chat',
    ],
    requiresApiKey: true,
    keyPlaceholder: 'sk-or-v1-...',
    supportsThinking: false,
    supportsStreamIncludeUsage: true,
    usesMaxCompletionTokens: false,
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    description: '高速推論（Llama / Qwen 等）',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
    ],
    requiresApiKey: true,
    keyPlaceholder: 'gsk_...',
    supportsThinking: false,
    supportsStreamIncludeUsage: true,
    usesMaxCompletionTokens: false,
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama / LM Studio',
    description: 'ローカル LLM（API キー不要・オフライン実行向け）',
    protocol: 'openai_compatible',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    suggestedModels: [
      'qwen2.5:14b',
      'llama3.1:8b',
      'gemma3:12b',
      'deepseek-r1:14b',
    ],
    requiresApiKey: false,
    keyPlaceholder: 'ローカル実行時は空欄で可',
    supportsThinking: false,
    supportsStreamIncludeUsage: false,
    usesMaxCompletionTokens: false,
  },
  openai_compatible: {
    id: 'openai_compatible',
    name: 'カスタム（OpenAI 互換）',
    description: 'Together / Fireworks / vLLM 等、任意の互換 URL',
    protocol: 'openai_compatible',
    defaultBaseUrl: '',
    defaultModel: '',
    suggestedModels: [],
    requiresApiKey: false,
    keyPlaceholder: 'API キー（不要な場合は空欄）',
    supportsThinking: false,
    supportsStreamIncludeUsage: false,
    usesMaxCompletionTokens: false,
  },
};

export const AI_PROVIDER_LIST: readonly AiProviderPreset[] = AI_PROVIDER_IDS.map(
  (id) => AI_PROVIDER_PRESETS[id],
);

export type AiProviderDefinition = {
  id: AiProviderId;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  models: readonly string[];
  apiKeyEnv: string;
  baseUrlEnv: string;
  modelEnv: string;
  keySetting: string;
};

const PROVIDER_ENV_KEYS: Record<
  AiProviderId,
  { apiKeyEnv: string; baseUrlEnv: string; modelEnv: string; keySetting: string }
> = {
  deepseek: {
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    baseUrlEnv: 'DEEPSEEK_BASE_URL',
    modelEnv: 'DEEPSEEK_MODEL',
    keySetting: 'deepseek_api_key',
  },
  openai: {
    apiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'OPENAI_BASE_URL',
    modelEnv: 'OPENAI_MODEL',
    keySetting: 'openai_api_key',
  },
  gemini: {
    apiKeyEnv: 'GEMINI_API_KEY',
    baseUrlEnv: 'GEMINI_BASE_URL',
    modelEnv: 'GEMINI_MODEL',
    keySetting: 'gemini_api_key',
  },
  anthropic: {
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    baseUrlEnv: 'ANTHROPIC_BASE_URL',
    modelEnv: 'ANTHROPIC_MODEL',
    keySetting: 'anthropic_api_key',
  },
  openrouter: {
    apiKeyEnv: 'OPENROUTER_API_KEY',
    baseUrlEnv: 'OPENROUTER_BASE_URL',
    modelEnv: 'OPENROUTER_MODEL',
    keySetting: 'openrouter_api_key',
  },
  groq: {
    apiKeyEnv: 'GROQ_API_KEY',
    baseUrlEnv: 'GROQ_BASE_URL',
    modelEnv: 'GROQ_MODEL',
    keySetting: 'groq_api_key',
  },
  ollama: {
    apiKeyEnv: 'OLLAMA_API_KEY',
    baseUrlEnv: 'OLLAMA_BASE_URL',
    modelEnv: 'OLLAMA_MODEL',
    keySetting: 'ollama_api_key',
  },
  openai_compatible: {
    apiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'OPENAI_BASE_URL',
    modelEnv: 'OPENAI_MODEL',
    keySetting: 'openai_api_key',
  },
};

function presetToDefinition(preset: AiProviderPreset): AiProviderDefinition {
  const envKeys = PROVIDER_ENV_KEYS[preset.id];
  return {
    id: preset.id,
    label: preset.name,
    description: preset.description,
    defaultBaseUrl: preset.defaultBaseUrl,
    defaultModel: preset.defaultModel,
    models: preset.suggestedModels,
    ...envKeys,
  };
}

export const AI_PROVIDERS: readonly AiProviderDefinition[] = [
  {
    id: 'deepseek',
    label: AI_PROVIDER_PRESETS.deepseek.name,
    description: 'DeepSeek API',
    defaultBaseUrl: AI_PROVIDER_PRESETS.deepseek.defaultBaseUrl,
    defaultModel: 'deepseek-flash',
    models: [
      'deepseek-flash',
      'deepseek-v4-pro',
      'deepseek-chat',
      'deepseek-reasoner',
    ],
    ...PROVIDER_ENV_KEYS.deepseek,
  },
  {
    id: 'gemini',
    label: AI_PROVIDER_PRESETS.gemini.name,
    description: 'Gemini API（OpenAI 互換）',
    defaultBaseUrl: AI_PROVIDER_PRESETS.gemini.defaultBaseUrl,
    defaultModel: AI_PROVIDER_PRESETS.gemini.defaultModel,
    models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    ...PROVIDER_ENV_KEYS.gemini,
  },
  {
    id: 'openai_compatible',
    label: AI_PROVIDER_PRESETS.openai.name,
    description: 'OpenAI API',
    defaultBaseUrl: AI_PROVIDER_PRESETS.openai.defaultBaseUrl,
    defaultModel: AI_PROVIDER_PRESETS.openai.defaultModel,
    models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o'],
    ...PROVIDER_ENV_KEYS.openai_compatible,
  },
];

export const PLACEHOLDER_API_KEYS = new Set([
  'your_api_key_here',
  'APIキー入力',
  'ここに取得したAPIキー',
]);

export function isAiProviderId(value: unknown): value is AiProviderId {
  return (
    typeof value === 'string' &&
    (AI_PROVIDER_IDS as readonly string[]).includes(value)
  );
}

export function getAiProviderPreset(id: AiProviderId): AiProviderPreset {
  return AI_PROVIDER_PRESETS[id];
}

export function getAiProvider(id: AiProviderId): AiProviderDefinition {
  const provider = AI_PROVIDERS.find((item) => item.id === id);
  if (provider) return provider;
  const preset = AI_PROVIDER_PRESETS[id];
  if (preset) return presetToDefinition(preset);
  throw new Error(`未知のAIプロバイダです: ${id}`);
}

export function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function cleanEnvApiKey(value: string | undefined): string | undefined {
  const trimmed = cleanEnvValue(value);
  if (!trimmed || PLACEHOLDER_API_KEYS.has(trimmed)) return undefined;
  return trimmed;
}

export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function detectProviderFromBaseUrl(baseUrl: string): AiProviderId | null {
  const lower = baseUrl.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (lower.includes('api.anthropic.com')) return 'anthropic';
  if (lower.includes('api.openai.com')) return 'openai';
  if (lower.includes('openrouter.ai')) return 'openrouter';
  if (lower.includes('groq.com')) return 'groq';
  if (lower.includes('api.deepseek.com')) return 'deepseek';
  if (lower.includes('localhost:11434') || lower.includes('127.0.0.1:11434')) {
    return 'ollama';
  }
  return null;
}

export function detectProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): AiProviderId {
  const explicit = cleanEnvValue(env.AI_PROVIDER)?.toLowerCase();
  if (explicit) {
    if (isAiProviderId(explicit)) return explicit;
    if (explicit === 'claude') return 'anthropic';
    if (explicit === 'local') return 'ollama';
    if (explicit === 'openai-compatible') return 'openai_compatible';
  }

  const deepseekUrl = cleanEnvValue(env.DEEPSEEK_BASE_URL) ?? '';
  const detectedFromDeepseekUrl = detectProviderFromBaseUrl(deepseekUrl);
  if (detectedFromDeepseekUrl && detectedFromDeepseekUrl !== 'deepseek') {
    return detectedFromDeepseekUrl;
  }
  if (
    deepseekUrl &&
    !deepseekUrl.includes('api.deepseek.com') &&
    (deepseekUrl.includes('openai.com') ||
      deepseekUrl.includes('groq.com') ||
      deepseekUrl.includes('openrouter.ai'))
  ) {
    return 'openai_compatible';
  }

  if (cleanEnvApiKey(env.DEEPSEEK_API_KEY)) return 'deepseek';
  if (cleanEnvApiKey(env.OPENAI_API_KEY)) return 'openai';
  if (cleanEnvApiKey(env.GEMINI_API_KEY)) return 'gemini';
  if (cleanEnvApiKey(env.ANTHROPIC_API_KEY)) return 'anthropic';
  if (cleanEnvApiKey(env.OPENROUTER_API_KEY)) return 'openrouter';
  if (cleanEnvApiKey(env.GROQ_API_KEY)) return 'groq';
  if (
    cleanEnvValue(env.OLLAMA_BASE_URL) ||
    cleanEnvValue(env.OLLAMA_MODEL)
  ) {
    return 'ollama';
  }

  return 'deepseek';
}

/**
 * 設定画面・API 互換用の 3 プロバイダ判定ラッパー。
 */
export function detectEnvProvider(
  env: Record<string, string | undefined> = process.env,
): AiProviderId {
  const detected = detectProviderFromEnv(env);
  if (detected === 'deepseek' || detected === 'gemini') return detected;
  return 'openai_compatible';
}

export function getEnvConfigForProvider(providerId: AiProviderId): {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
} {
  switch (providerId) {
    case 'deepseek':
      return {
        apiKey: cleanEnvApiKey(process.env.DEEPSEEK_API_KEY),
        baseUrl: cleanEnvValue(process.env.DEEPSEEK_BASE_URL),
        model: cleanEnvValue(process.env.DEEPSEEK_MODEL),
      };
    case 'openai':
      return {
        apiKey: cleanEnvApiKey(process.env.OPENAI_API_KEY),
        baseUrl: cleanEnvValue(process.env.OPENAI_BASE_URL),
        model: cleanEnvValue(process.env.OPENAI_MODEL),
      };
    case 'gemini': {
      const legacyUrl = cleanEnvValue(process.env.DEEPSEEK_BASE_URL);
      const isLegacyGemini =
        legacyUrl && detectProviderFromBaseUrl(legacyUrl) === 'gemini';
      return {
        apiKey:
          cleanEnvApiKey(process.env.GEMINI_API_KEY) ??
          (isLegacyGemini
            ? cleanEnvApiKey(process.env.DEEPSEEK_API_KEY)
            : undefined),
        baseUrl:
          cleanEnvValue(process.env.GEMINI_BASE_URL) ??
          (isLegacyGemini ? legacyUrl : undefined),
        model:
          cleanEnvValue(process.env.GEMINI_MODEL) ??
          (isLegacyGemini ? cleanEnvValue(process.env.DEEPSEEK_MODEL) : undefined),
      };
    }
    case 'anthropic':
      return {
        apiKey: cleanEnvApiKey(process.env.ANTHROPIC_API_KEY),
        baseUrl: cleanEnvValue(process.env.ANTHROPIC_BASE_URL),
        model: cleanEnvValue(process.env.ANTHROPIC_MODEL),
      };
    case 'openrouter':
      return {
        apiKey: cleanEnvApiKey(process.env.OPENROUTER_API_KEY),
        baseUrl: cleanEnvValue(process.env.OPENROUTER_BASE_URL),
        model: cleanEnvValue(process.env.OPENROUTER_MODEL),
      };
    case 'groq':
      return {
        apiKey: cleanEnvApiKey(process.env.GROQ_API_KEY),
        baseUrl: cleanEnvValue(process.env.GROQ_BASE_URL),
        model: cleanEnvValue(process.env.GROQ_MODEL),
      };
    case 'ollama':
      return {
        apiKey: cleanEnvApiKey(process.env.OLLAMA_API_KEY),
        baseUrl: cleanEnvValue(process.env.OLLAMA_BASE_URL),
        model: cleanEnvValue(process.env.OLLAMA_MODEL),
      };
    case 'openai_compatible':
      return {
        apiKey:
          cleanEnvApiKey(process.env.AI_API_KEY) ??
          cleanEnvApiKey(process.env.DEEPSEEK_API_KEY),
        baseUrl:
          cleanEnvValue(process.env.AI_BASE_URL) ??
          cleanEnvValue(process.env.DEEPSEEK_BASE_URL),
        model:
          cleanEnvValue(process.env.AI_MODEL) ??
          cleanEnvValue(process.env.DEEPSEEK_MODEL),
      };
  }
}
