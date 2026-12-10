import { query } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/security/secret-box';

const SETTING_KEY = 'deepseek_api_key';
const PLACEHOLDER_KEYS = new Set([
  'your_api_key_here',
  'APIキー入力',
  'ここに取得したAPIキー',
]);

let runtimeApiKey: string | undefined;
let loaded = false;
let loadPromise: Promise<void> | null = null;

function envApiKey(): string | undefined {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key || PLACEHOLDER_KEYS.has(key)) return undefined;
  return key;
}

export function getRuntimeApiKey(): string | undefined {
  return runtimeApiKey;
}

export function isValidApiKeyFormat(value: string): boolean {
  const key = value.trim();
  return key.length >= 16 && key.length <= 300 && /^[\x21-\x7e]+$/.test(key);
}

export function maskApiKey(value: string): string {
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 3)}••••••••${value.slice(-4)}`;
}

export async function initializeStoredApiKey(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const result = await query<{ value: string }>(
        `SELECT value FROM ws_app_settings WHERE key = $1`,
        [SETTING_KEY],
      );
      const encrypted = result.rows[0]?.value;
      if (encrypted) {
        runtimeApiKey = (await decryptSecret(encrypted)).trim() || undefined;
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

export async function setStoredApiKey(apiKey: string): Promise<void> {
  await initializeStoredApiKey();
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
    [SETTING_KEY, encrypted],
  );
  runtimeApiKey = normalized;
  loaded = true;
}

export async function clearStoredApiKey(): Promise<void> {
  await initializeStoredApiKey();
  await query(`DELETE FROM ws_app_settings WHERE key = $1`, [SETTING_KEY]);
  runtimeApiKey = undefined;
  loaded = true;
}

export type AiKeySource = 'db' | 'env' | 'none';

export type AiKeyStatus = {
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  model: string;
};

export async function getAiKeyStatus(): Promise<AiKeyStatus> {
  await initializeStoredApiKey();
  const key = runtimeApiKey ?? envApiKey();
  const source: AiKeySource = runtimeApiKey
    ? 'db'
    : envApiKey()
      ? 'env'
      : 'none';
  return {
    configured: Boolean(key),
    source,
    maskedKey: key ? maskApiKey(key) : null,
    model: process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-flash',
  };
}

export type ApiKeyTestResult = {
  ok: boolean;
  message: string;
};

export async function testApiKey(apiKey: string): Promise<ApiKeyTestResult> {
  const normalized = apiKey.trim();
  if (!isValidApiKeyFormat(normalized)) {
    return { ok: false, message: 'API キーの形式を確認してください' };
  }

  const baseUrl = (
    process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com/v1'
  ).replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${normalized}` },
      signal: controller.signal,
    });
    if (response.ok) {
      return { ok: true, message: '接続できました' };
    }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: 'API キーが拒否されました' };
    }
    if (response.status === 402) {
      return { ok: false, message: 'API の残高が不足しています' };
    }
    if (response.status === 429) {
      return { ok: false, message: 'レート制限に達しています。少し待ってください' };
    }
    return {
      ok: false,
      message: `接続テストに失敗しました（HTTP ${response.status}）`,
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { ok: false, message: '接続テストがタイムアウトしました' };
    }
    return { ok: false, message: 'AI プロバイダに接続できませんでした' };
  } finally {
    clearTimeout(timer);
  }
}
