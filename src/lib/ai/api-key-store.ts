import { query } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/security/secret-box';
import {
  AI_PROVIDER_LIST,
  cleanEnvValue,
  detectProviderFromEnv,
  getAiProviderPreset,
  getEnvConfigForProvider,
  isAiProviderId,
  isValidHttpUrl,
  normalizeBaseUrl,
  type AiProviderId,
} from './providers';
import { ANTHROPIC_VERSION } from './anthropic';

const MULTI_SETTING_KEY = 'ai_provider_config_v1';
const LEGACY_DEEPSEEK_KEY = 'deepseek_api_key';

export type StoredProviderConfig = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
};

export type StoredAiSettings = {
  activeProvider: AiProviderId;
  providers: Partial<Record<AiProviderId, StoredProviderConfig>>;
};

let runtimeSettings: StoredAiSettings | null = null;
let loaded = false;
let loadPromise: Promise<void> | null = null;

export function getRuntimeAiSettings(): StoredAiSettings | null {
  return runtimeSettings;
}

export function getRuntimeApiKey(): string | undefined {
  if (!runtimeSettings) return undefined;
  return runtimeSettings.providers[runtimeSettings.activeProvider]?.apiKey;
}

export function isValidApiKeyFormat(value: string): boolean {
  const key = value.trim();
  return key.length >= 16 && key.length <= 512 && /^[\x21-\x7e]+$/.test(key);
}

export function maskApiKey(value: string): string {
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 3)}••••••••${value.slice(-4)}`;
}

function parseStoredSettings(raw: string): StoredAiSettings | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const record = parsed as {
    activeProvider?: unknown;
    providers?: unknown;
  };
  if (
    typeof record.activeProvider !== 'string' ||
    !isAiProviderId(record.activeProvider)
  ) {
    return null;
  }

  const providers: Partial<Record<AiProviderId, StoredProviderConfig>> = {};
  if (typeof record.providers === 'object' && record.providers !== null) {
    for (const [key, entry] of Object.entries(
      record.providers as Record<string, unknown>,
    )) {
      if (!isAiProviderId(key) || typeof entry !== 'object' || entry === null) {
        continue;
      }
      const configRecord = entry as {
        apiKey?: unknown;
        baseUrl?: unknown;
        model?: unknown;
      };
      const apiKey =
        typeof configRecord.apiKey === 'string' && configRecord.apiKey.trim()
          ? configRecord.apiKey.trim()
          : undefined;
      const baseUrl =
        typeof configRecord.baseUrl === 'string' && configRecord.baseUrl.trim()
          ? normalizeBaseUrl(configRecord.baseUrl)
          : undefined;
      const model =
        typeof configRecord.model === 'string' && configRecord.model.trim()
          ? configRecord.model.trim()
          : undefined;
      if (apiKey || baseUrl || model) {
        providers[key] = { apiKey, baseUrl, model };
      }
    }
  }

  return {
    activeProvider: record.activeProvider,
    providers,
  };
}

export async function initializeStoredApiKey(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const result = await query<{ key: string; value: string }>(
        `SELECT key, value FROM ws_app_settings WHERE key IN ($1, $2)`,
        [MULTI_SETTING_KEY, LEGACY_DEEPSEEK_KEY],
      );
      const byKey = new Map(result.rows.map((row) => [row.key, row.value]));

      const multiEncrypted = byKey.get(MULTI_SETTING_KEY);
      if (multiEncrypted) {
        const decrypted = await decryptSecret(multiEncrypted);
        const parsed = parseStoredSettings(decrypted);
        if (parsed) {
          runtimeSettings = parsed;
          return;
        }
      }

      const legacyEncrypted = byKey.get(LEGACY_DEEPSEEK_KEY);
      if (legacyEncrypted) {
        const legacyKey = (await decryptSecret(legacyEncrypted)).trim();
        if (legacyKey) {
          runtimeSettings = {
            activeProvider: 'deepseek',
            providers: {
              deepseek: { apiKey: legacyKey },
            },
          };
        }
      }
    } catch (error) {
      console.error('ai settings: stored key load failed', error);
    } finally {
      loaded = true;
      loadPromise = null;
    }
  })();
  return loadPromise;
}

async function persistStoredSettings(settings: StoredAiSettings): Promise<void> {
  const encrypted = await encryptSecret(JSON.stringify(settings));
  await query(
    `INSERT INTO ws_app_settings (key, value, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [MULTI_SETTING_KEY, encrypted],
  );
  runtimeSettings = settings;
  loaded = true;
}

export async function setStoredApiKey(apiKey: string): Promise<void> {
  await initializeStoredApiKey();
  const normalized = apiKey.trim();
  if (!isValidApiKeyFormat(normalized)) {
    throw new Error('API キーの形式が正しくありません');
  }
  const current: StoredAiSettings = runtimeSettings ?? {
    activeProvider: 'deepseek',
    providers: {},
  };
  const next: StoredAiSettings = {
    activeProvider: current.activeProvider,
    providers: {
      ...current.providers,
      [current.activeProvider]: {
        ...current.providers[current.activeProvider],
        apiKey: normalized,
      },
    },
  };
  await persistStoredSettings(next);
}

export async function clearStoredApiKey(): Promise<void> {
  await initializeStoredApiKey();
  await query(`DELETE FROM ws_app_settings WHERE key IN ($1, $2)`, [
    MULTI_SETTING_KEY,
    LEGACY_DEEPSEEK_KEY,
  ]);
  runtimeSettings = null;
  loaded = true;
}

export type AiKeySource = 'db' | 'env' | 'none';

export type AiKeyStatus = {
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  model: string;
};

export type ProviderStatusEntry = {
  id: AiProviderId;
  name: string;
  description: string;
  protocol: 'openai_compatible' | 'anthropic';
  requiresApiKey: boolean;
  keyPlaceholder: string;
  suggestedModels: readonly string[];
  defaultBaseUrl: string;
  defaultModel: string;
  configured: boolean;
  source: AiKeySource;
  hasStoredKey: boolean;
  hasStoredConfig: boolean;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
};

export type AiSettingsStatus = {
  activeProvider: AiProviderId;
  activeProviderName: string;
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
  hasDbSettings: boolean;
  providers: ProviderStatusEntry[];
};

export function resolveProviderRuntimeValues(providerId: AiProviderId): {
  provider: AiProviderId;
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  source: AiKeySource;
  hasStoredKey: boolean;
  hasStoredConfig: boolean;
  configured: boolean;
} {
  const preset = getAiProviderPreset(providerId);
  const stored = runtimeSettings?.providers[providerId];
  const env = getEnvConfigForProvider(providerId);

  const apiKey = stored?.apiKey ?? env.apiKey;
  const baseUrl = normalizeBaseUrl(
    stored?.baseUrl || env.baseUrl || preset.defaultBaseUrl,
  );
  const model = stored?.model || env.model || preset.defaultModel;

  const hasStoredKey = Boolean(stored?.apiKey);
  const hasStoredConfig = Boolean(
    stored?.apiKey || stored?.baseUrl || stored?.model,
  );

  const source: AiKeySource = hasStoredKey
    ? 'db'
    : env.apiKey
      ? 'env'
      : hasStoredConfig && !preset.requiresApiKey
        ? 'db'
        : !preset.requiresApiKey && (env.baseUrl || env.model)
          ? 'env'
          : 'none';

  const configured = preset.requiresApiKey
    ? Boolean(apiKey && baseUrl && model)
    : Boolean(baseUrl && model);

  return {
    provider: providerId,
    apiKey,
    baseUrl,
    model,
    source,
    hasStoredKey,
    hasStoredConfig,
    configured,
  };
}

export function resolveActiveProviderId(): AiProviderId {
  if (runtimeSettings) {
    return runtimeSettings.activeProvider;
  }
  return detectProviderFromEnv();
}

export async function getAiSettingsStatus(): Promise<AiSettingsStatus> {
  await initializeStoredApiKey();
  const activeProvider = resolveActiveProviderId();
  const activePreset = getAiProviderPreset(activeProvider);

  const providers: ProviderStatusEntry[] = AI_PROVIDER_LIST.map((preset) => {
    const resolved = resolveProviderRuntimeValues(preset.id);
    return {
      id: preset.id,
      name: preset.name,
      description: preset.description,
      protocol: preset.protocol,
      requiresApiKey: preset.requiresApiKey,
      keyPlaceholder: preset.keyPlaceholder,
      suggestedModels: preset.suggestedModels,
      defaultBaseUrl: preset.defaultBaseUrl,
      defaultModel: preset.defaultModel,
      configured: resolved.configured,
      source: resolved.source,
      hasStoredKey: resolved.hasStoredKey,
      hasStoredConfig: resolved.hasStoredConfig,
      maskedKey: resolved.apiKey ? maskApiKey(resolved.apiKey) : null,
      baseUrl: resolved.baseUrl,
      model: resolved.model,
    };
  });

  const activeEntry =
    providers.find((entry) => entry.id === activeProvider) ?? providers[0];

  return {
    activeProvider,
    activeProviderName: activePreset.name,
    configured: activeEntry.configured,
    source: activeEntry.source,
    maskedKey: activeEntry.maskedKey,
    baseUrl: activeEntry.baseUrl,
    model: activeEntry.model,
    hasDbSettings: Boolean(runtimeSettings),
    providers,
  };
}

export async function getAiKeyStatus(): Promise<AiKeyStatus> {
  const status = await getAiSettingsStatus();
  return {
    configured: status.configured,
    source: status.source,
    maskedKey: status.maskedKey,
    model: status.model,
  };
}

export type SaveProviderSettingsInput = {
  provider: AiProviderId;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
};

export type ApiKeyTestResult = {
  ok: boolean;
  message: string;
};

async function testOpenAiCompatibleModels(
  baseUrl: string,
  apiKey: string | undefined,
  model: string,
  usesMaxCompletionTokens: boolean,
  signal: AbortSignal,
): Promise<ApiKeyTestResult> {
  const headers: Record<string, string> = {};
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  const response = await fetch(`${baseUrl}/models`, {
    headers,
    signal,
  });

  if (response.ok) {
    return { ok: true, message: '接続できました' };
  }

  // 一部のプロキシや互換エンドポイントでは /models が未実装のことがあるため最小リクエストで確認する
  if (response.status === 404 || response.status === 405) {
    const pingResponse = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        ...(usesMaxCompletionTokens
          ? { max_completion_tokens: 1 }
          : { max_tokens: 1 }),
      }),
      signal,
    });
    if (pingResponse.ok) {
      return { ok: true, message: '接続できました' };
    }
    return mapTestHttpFailure(pingResponse.status);
  }

  return mapTestHttpFailure(response.status);
}

async function testAnthropicModels(
  baseUrl: string,
  apiKey: string,
  model: string,
  signal: AbortSignal,
): Promise<ApiKeyTestResult> {
  const headers = {
    'x-api-key': apiKey,
    'anthropic-version': ANTHROPIC_VERSION,
  };
  const response = await fetch(`${baseUrl}/models`, {
    headers,
    signal,
  });

  if (response.ok) {
    return { ok: true, message: '接続できました' };
  }

  if (response.status === 404 || response.status === 405) {
    const pingResponse = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }],
      }),
      signal,
    });
    if (pingResponse.ok) {
      return { ok: true, message: '接続できました' };
    }
    return mapTestHttpFailure(pingResponse.status);
  }

  return mapTestHttpFailure(response.status);
}

function mapTestHttpFailure(status: number): ApiKeyTestResult {
  if (status === 401 || status === 403) {
    return { ok: false, message: 'API キーが拒否されました' };
  }
  if (status === 402) {
    return { ok: false, message: 'API の残高が不足しています' };
  }
  if (status === 429) {
    return { ok: false, message: 'レート制限に達しています。少し待ってください' };
  }
  return {
    ok: false,
    message: `接続テストに失敗しました（HTTP ${status}）`,
  };
}

export async function testProviderConnection(input: {
  provider: AiProviderId;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}): Promise<ApiKeyTestResult> {
  await initializeStoredApiKey();
  const preset = getAiProviderPreset(input.provider);
  const current = resolveProviderRuntimeValues(input.provider);

  const submittedKey = cleanEnvValue(input.apiKey);
  if (submittedKey && !isValidApiKeyFormat(submittedKey)) {
    return { ok: false, message: 'API キーの形式を確認してください' };
  }
  const effectiveKey = submittedKey ?? current.apiKey;
  if (preset.requiresApiKey && !effectiveKey) {
    return { ok: false, message: 'API キーを入力してください' };
  }

  const effectiveBaseUrl = normalizeBaseUrl(
    input.baseUrl?.trim() || current.baseUrl || preset.defaultBaseUrl,
  );
  if (!isValidHttpUrl(effectiveBaseUrl)) {
    return { ok: false, message: 'Base URL を http:// または https:// で指定してください' };
  }

  const effectiveModel =
    input.model?.trim() || current.model || preset.defaultModel;
  if (!effectiveModel) {
    return { ok: false, message: 'モデル名を入力してください' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    if (preset.protocol === 'anthropic') {
      return await testAnthropicModels(
        effectiveBaseUrl,
        effectiveKey ?? '',
        effectiveModel,
        controller.signal,
      );
    }
    return await testOpenAiCompatibleModels(
      effectiveBaseUrl,
      effectiveKey,
      effectiveModel,
      preset.usesMaxCompletionTokens,
      controller.signal,
    );
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { ok: false, message: '接続テストがタイムアウトしました' };
    }
    return { ok: false, message: `${preset.name} に接続できませんでした` };
  } finally {
    clearTimeout(timer);
  }
}

export async function testApiKey(apiKey: string): Promise<ApiKeyTestResult> {
  const active = resolveActiveProviderId();
  return testProviderConnection({
    provider: active,
    apiKey,
  });
}

export async function saveProviderSettings(
  input: SaveProviderSettingsInput,
): Promise<void> {
  await initializeStoredApiKey();
  const preset = getAiProviderPreset(input.provider);
  const existing = runtimeSettings?.providers[input.provider];
  const env = getEnvConfigForProvider(input.provider);

  const submittedKey = cleanEnvValue(input.apiKey);
  if (submittedKey && !isValidApiKeyFormat(submittedKey)) {
    throw new Error('API キーの形式が正しくありません');
  }

  const nextBaseUrl = normalizeBaseUrl(
    input.baseUrl?.trim() || existing?.baseUrl || env.baseUrl || preset.defaultBaseUrl,
  );
  if (!isValidHttpUrl(nextBaseUrl)) {
    throw new Error('Base URL の形式が正しくありません');
  }

  const nextModel =
    input.model?.trim() || existing?.model || env.model || preset.defaultModel;
  if (!nextModel) {
    throw new Error('モデル名を入力してください');
  }

  const effectiveKey = submittedKey ?? existing?.apiKey ?? env.apiKey;
  if (preset.requiresApiKey && !effectiveKey) {
    throw new Error('API キーを入力してください');
  }

  const providerEntry: StoredProviderConfig = {
    ...(submittedKey
      ? { apiKey: submittedKey }
      : existing?.apiKey
        ? { apiKey: existing.apiKey }
        : {}),
    baseUrl: nextBaseUrl,
    model: nextModel,
  };

  const next: StoredAiSettings = {
    activeProvider: input.provider,
    providers: {
      ...(runtimeSettings?.providers ?? {}),
      [input.provider]: providerEntry,
    },
  };

  await persistStoredSettings(next);
}

export async function clearProviderSettings(
  provider?: AiProviderId,
): Promise<void> {
  await initializeStoredApiKey();
  if (!provider || !runtimeSettings) {
    await clearStoredApiKey();
    return;
  }

  const remaining = { ...runtimeSettings.providers };
  delete remaining[provider];

  if (Object.keys(remaining).length === 0) {
    await clearStoredApiKey();
    return;
  }

  const remainingIds = Object.keys(remaining).filter(isAiProviderId);
  const nextActive =
    runtimeSettings.activeProvider === provider
      ? remainingIds[0] ?? detectProviderFromEnv()
      : runtimeSettings.activeProvider;

  await persistStoredSettings({
    activeProvider: nextActive,
    providers: remaining,
  });
}
