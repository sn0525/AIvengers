import { query } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/security/secret-box';
import {
  AI_PROVIDERS,
  detectEnvProvider,
  getAiProvider,
  isAiProviderId,
  type AiProviderDefinition,
  type AiProviderId,
} from './providers';

const PLACEHOLDER_KEYS = new Set([
  'your_api_key_here',
  'APIキー入力',
  'ここに取得したAPIキー',
]);

let runtimeProvider: AiProviderId | undefined;
let runtimeModel: string | undefined;
const runtimeKeys: Partial<Record<AiProviderId, string>> = {};
let loaded = false;
let loadPromise: Promise<void> | null = null;

function envValue(name: string): string | undefined {
  const value = process.env[name]?.trim();
  if (!value || PLACEHOLDER_KEYS.has(value)) return undefined;
  return value;
}

function envApiKeyFor(provider: AiProviderDefinition): string | undefined {
  const direct = envValue(provider.apiKeyEnv);
  if (direct) return direct;

  // 既存の .env.local は DeepSeek の変数名だけを使っていた。
  // Gemini / OpenAI を環境変数だけで試す場合も、その互換ルートを残す。
  if (detectEnvProvider() === provider.id) {
    return provider.id === 'deepseek' ? direct : envValue('DEEPSEEK_API_KEY');
  }
  return undefined;
}

function resolveApiKey(provider: AiProviderDefinition): {
  apiKey: string | undefined;
  source: AiKeySource;
} {
  const stored = runtimeKeys[provider.id];
  if (stored) return { apiKey: stored, source: 'db' };
  const envKey = envApiKeyFor(provider);
  if (envKey) return { apiKey: envKey, source: 'env' };
  return { apiKey: undefined, source: 'none' };
}

function resolveBaseUrl(provider: AiProviderDefinition): string {
  const direct = envValue(provider.baseUrlEnv);
  if (direct) return direct.replace(/\/+$/, '');
  if (detectEnvProvider() === provider.id) {
    const legacy = envValue('DEEPSEEK_BASE_URL');
    if (legacy) return legacy.replace(/\/+$/, '');
  }
  return provider.defaultBaseUrl.replace(/\/+$/, '');
}

function resolveEnvModel(provider: AiProviderDefinition): string {
  const direct = envValue(provider.modelEnv);
  if (direct) return direct;
  if (detectEnvProvider() === provider.id) {
    const legacy = envValue('DEEPSEEK_MODEL');
    if (legacy) return legacy;
  }
  return envValue('AI_MODEL') ?? provider.defaultModel;
}

function resolveModel(
  provider: AiProviderDefinition,
  requestedModel?: string,
): string {
  const requested = requestedModel?.trim();
  if (requested) return requested;
  if (runtimeProvider === provider.id && runtimeModel) return runtimeModel;
  return resolveEnvModel(provider);
}

export function isValidApiKeyFormat(value: string): boolean {
  const key = value.trim();
  return key.length >= 16 && key.length <= 300 && /^[\x21-\x7e]+$/.test(key);
}

export function isValidModelId(value: string): boolean {
  const model = value.trim();
  return model.length >= 1 && model.length <= 100 && /^[\x21-\x7e]+$/.test(model);
}

export function maskApiKey(value: string): string {
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 3)}••••••••${value.slice(-4)}`;
}

export type AiKeySource = 'db' | 'env' | 'none';

export type ResolvedAiConnection = {
  provider: AiProviderId;
  providerLabel: string;
  description: string;
  apiKey: string | undefined;
  source: AiKeySource;
  baseUrl: string;
  model: string;
};

export function getProviderConnection(
  providerId: AiProviderId,
  requestedModel?: string,
): ResolvedAiConnection {
  const provider = getAiProvider(providerId);
  const key = resolveApiKey(provider);
  return {
    provider: provider.id,
    providerLabel: provider.label,
    description: provider.description,
    apiKey: key.apiKey,
    source: key.source,
    baseUrl: resolveBaseUrl(provider),
    model: resolveModel(provider, requestedModel),
  };
}

export function getResolvedAiConnection(): ResolvedAiConnection {
  const providerId = runtimeProvider ?? detectEnvProvider();
  return getProviderConnection(
    providerId,
    runtimeProvider === providerId ? runtimeModel : undefined,
  );
}

export function getRuntimeApiKey(): string | undefined {
  return getResolvedAiConnection().apiKey;
}

export async function initializeStoredApiKey(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const settingKeys = [
        ...AI_PROVIDERS.map((provider) => provider.keySetting),
        'ai_provider',
        'ai_model',
      ];
      const result = await query<{ key: string; value: string }>(
        `SELECT key, value FROM ws_app_settings WHERE key = ANY($1::text[])`,
        [settingKeys],
      );

      for (const row of result.rows) {
        if (row.key === 'ai_provider') {
          if (isAiProviderId(row.value)) {
            runtimeProvider = row.value;
          }
          continue;
        }
        if (row.key === 'ai_model') {
          if (isValidModelId(row.value)) {
            runtimeModel = row.value.trim();
          }
          continue;
        }

        const provider = AI_PROVIDERS.find(
          (item) => item.keySetting === row.key,
        );
        if (!provider) continue;
        try {
          const decrypted = (await decryptSecret(row.value)).trim();
          if (decrypted) runtimeKeys[provider.id] = decrypted;
        } catch (error) {
          console.error(
            `ai settings: stored key load failed (${provider.id})`,
            error,
          );
        }
      }
    } catch (error) {
      console.error('ai settings: stored settings load failed', error);
    } finally {
      loaded = true;
      loadPromise = null;
    }
  })();
  return loadPromise;
}

export async function setStoredAiKey(
  providerId: AiProviderId,
  apiKey: string,
): Promise<void> {
  await initializeStoredApiKey();
  const provider = getAiProvider(providerId);
  const normalized = apiKey.trim();
  if (!isValidApiKeyFormat(normalized)) {
    throw new Error('API キーの形式が正しくありません');
  }
  const encrypted = await encryptSecret(normalized);
  await query(
    `INSERT INTO ws_app_settings (key, value, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [provider.keySetting, encrypted],
  );
  runtimeKeys[provider.id] = normalized;
  loaded = true;
}

export async function setStoredAiSelection(
  providerId: AiProviderId,
  model: string,
): Promise<void> {
  await initializeStoredApiKey();
  const provider = getAiProvider(providerId);
  const normalized = model.trim();
  if (!isValidModelId(normalized)) {
    throw new Error('モデル名の形式が正しくありません');
  }
  await query(
    `INSERT INTO ws_app_settings (key, value, updated_at)
     VALUES ('ai_provider', $1, now()), ('ai_model', $2, now())
     ON CONFLICT (key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [provider.id, normalized],
  );
  runtimeProvider = provider.id;
  runtimeModel = normalized;
  loaded = true;
}

export async function clearStoredApiKey(
  providerId: AiProviderId = 'deepseek',
): Promise<void> {
  await initializeStoredApiKey();
  const provider = getAiProvider(providerId);
  await query(`DELETE FROM ws_app_settings WHERE key = $1`, [
    provider.keySetting,
  ]);
  runtimeKeys[provider.id] = undefined;
  loaded = true;
}

export type AiProviderKeyStatus = {
  id: AiProviderId;
  label: string;
  description: string;
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  defaultModel: string;
  models: string[];
};

export type AiKeyStatus = {
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  model: string;
  provider: AiProviderId;
  providerLabel: string;
  providers: AiProviderKeyStatus[];
};

export async function getAiKeyStatus(): Promise<AiKeyStatus> {
  await initializeStoredApiKey();
  const connection = getResolvedAiConnection();

  const providers = AI_PROVIDERS.map((provider) => {
    const key = resolveApiKey(provider);
    const models = [...provider.models];
    if (
      provider.id === connection.provider &&
      !models.includes(connection.model)
    ) {
      models.unshift(connection.model);
    }
    return {
      id: provider.id,
      label: provider.label,
      description: provider.description,
      configured: Boolean(key.apiKey),
      source: key.source,
      maskedKey: key.apiKey ? maskApiKey(key.apiKey) : null,
      defaultModel: provider.defaultModel,
      models,
    };
  });

  return {
    configured: Boolean(connection.apiKey),
    source: connection.source,
    maskedKey: connection.apiKey ? maskApiKey(connection.apiKey) : null,
    model: connection.model,
    provider: connection.provider,
    providerLabel: connection.providerLabel,
    providers,
  };
}

export type ApiKeyTestResult = {
  ok: boolean;
  message: string;
};

export async function testApiKey(
  providerId: AiProviderId,
  apiKey: string,
): Promise<ApiKeyTestResult> {
  const normalized = apiKey.trim();
  if (!isValidApiKeyFormat(normalized)) {
    return { ok: false, message: 'API キーの形式を確認してください' };
  }

  const provider = getAiProvider(providerId);
  const baseUrl = resolveBaseUrl(provider);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${normalized}` },
      signal: controller.signal,
    });
    if (response.ok) {
      return { ok: true, message: `${provider.label}に接続できました` };
    }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: `${provider.label}のAPIキーが拒否されました` };
    }
    if (response.status === 402) {
      return {
        ok: false,
        message: `${provider.label}のAPIの残高が不足しています`,
      };
    }
    if (response.status === 429) {
      return {
        ok: false,
        message: `${provider.label}のレート制限に達しています。少し待ってください`,
      };
    }
    return {
      ok: false,
      message: `${provider.label}への接続テストに失敗しました（HTTP ${response.status}）`,
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { ok: false, message: '接続テストがタイムアウトしました' };
    }
    return { ok: false, message: `${provider.label}に接続できませんでした` };
  } finally {
    clearTimeout(timer);
  }
}
