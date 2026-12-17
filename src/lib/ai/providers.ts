export type AiProviderId = 'deepseek' | 'gemini' | 'openai_compatible';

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

export const AI_PROVIDERS: readonly AiProviderDefinition[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    description: 'DeepSeek API',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-flash',
    models: [
      'deepseek-flash',
      'deepseek-v4-pro',
      'deepseek-chat',
      'deepseek-reasoner',
    ],
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    baseUrlEnv: 'DEEPSEEK_BASE_URL',
    modelEnv: 'DEEPSEEK_MODEL',
    keySetting: 'deepseek_api_key',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    description: 'Gemini API（OpenAI 互換）',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    apiKeyEnv: 'GEMINI_API_KEY',
    baseUrlEnv: 'GEMINI_BASE_URL',
    modelEnv: 'GEMINI_MODEL',
    keySetting: 'gemini_api_key',
  },
  {
    id: 'openai_compatible',
    label: 'OpenAI',
    description: 'OpenAI API',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o'],
    apiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'OPENAI_BASE_URL',
    modelEnv: 'OPENAI_MODEL',
    keySetting: 'openai_api_key',
  },
];

export const AI_PROVIDER_IDS = AI_PROVIDERS.map((provider) => provider.id);

export function isAiProviderId(value: unknown): value is AiProviderId {
  return (
    typeof value === 'string' &&
    AI_PROVIDERS.some((provider) => provider.id === value)
  );
}

export function getAiProvider(id: AiProviderId): AiProviderDefinition {
  const provider = AI_PROVIDERS.find((item) => item.id === id);
  if (!provider) {
    throw new Error(`未知のAIプロバイダです: ${id}`);
  }
  return provider;
}

/**
 * UI で選択した設定がまだ無い場合に、環境変数から使用するAIを推定する。
 * DeepSeek の変数名は既存の .env.local を壊さないよう、Gemini／OpenAI 互換にも
 * フォールバックとして使う。
 */
export function detectEnvProvider(
  env: Record<string, string | undefined> = process.env,
): AiProviderId {
  const explicit = env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit === 'deepseek' || explicit === 'gemini') return explicit;
  if (
    explicit === 'openai' ||
    explicit === 'openai_compatible' ||
    explicit === 'openai-compatible'
  ) {
    return 'openai_compatible';
  }

  const baseUrl = env.DEEPSEEK_BASE_URL?.trim() ?? '';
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
