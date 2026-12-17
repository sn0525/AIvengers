import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  clearStoredApiKey,
  getAiKeyStatus,
  getProviderConnection,
  initializeStoredApiKey,
  isValidModelId,
  setStoredAiKey,
  setStoredAiSelection,
  testApiKey,
} from '@/lib/ai/api-key-store';
import {
  getAiProvider,
  isAiProviderId,
  type AiProviderId,
} from '@/lib/ai/providers';
import { isLocalRequestHeaders } from '@/lib/security/local-request';

const saveSchema = z.object({
  provider: z.enum(['deepseek', 'gemini', 'openai_compatible']).optional(),
  model: z.string().trim().min(1).max(100).optional(),
  apiKey: z.string().trim().min(16).max(300).optional(),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

function localOnly(request: Request): Response | null {
  if (!isLocalRequestHeaders(request.headers)) {
    return jsonError(
      403,
      'LOCAL_ONLY',
      'AI 接続設定はサーバーを起動した PC からのみ変更できます',
    );
  }
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== request.headers.get('host')) {
        return jsonError(403, 'ORIGIN_MISMATCH', '不正な送信元です');
      }
    } catch {
      return jsonError(403, 'ORIGIN_MISMATCH', '不正な送信元です');
    }
  }
  return null;
}

export async function GET(request: Request) {
  await connection();
  const denied = localOnly(request);
  if (denied) return denied;
  await initializeStoredApiKey();
  return NextResponse.json(await getAiKeyStatus());
}

export async function POST(request: Request) {
  await connection();
  const denied = localOnly(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'AI の設定を確認してください');
  }

  await initializeStoredApiKey();
  const current = await getAiKeyStatus();
  const provider: AiProviderId = parsed.data.provider ?? current.provider;
  const model =
    parsed.data.model?.trim() ||
    (provider === current.provider
      ? current.model
      : getProviderConnection(provider).model);
  if (!isValidModelId(model)) {
    return jsonError(400, 'VALIDATION_ERROR', 'モデル名を確認してください');
  }

  const newApiKey = parsed.data.apiKey?.trim();
  const existing = getProviderConnection(provider, model);
  const apiKeyToTest = newApiKey || existing.apiKey;
  if (!apiKeyToTest) {
    const providerName = getAiProvider(provider).label;
    return jsonError(
      400,
      'API_KEY_REQUIRED',
      `${providerName}のAPIキーを入力してください`,
    );
  }

  const test = await testApiKey(provider, apiKeyToTest);
  if (!test.ok) {
    return jsonError(400, 'AI_KEY_TEST_FAILED', test.message);
  }

  try {
    if (newApiKey) {
      await setStoredAiKey(provider, newApiKey);
    }
    await setStoredAiSelection(provider, model);
  } catch (error) {
    console.error('ai settings: save failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'AI の設定を保存できませんでした');
  }

  return NextResponse.json(await getAiKeyStatus());
}

export async function DELETE(request: Request) {
  await connection();
  const denied = localOnly(request);
  if (denied) return denied;
  await initializeStoredApiKey();

  const requested = new URL(request.url).searchParams.get('provider');
  const current = await getAiKeyStatus();
  const provider: AiProviderId = isAiProviderId(requested)
    ? requested
    : current.provider;
  try {
    await clearStoredApiKey(provider);
  } catch (error) {
    console.error('ai settings: clear failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'API キーを削除できませんでした');
  }
  return NextResponse.json(await getAiKeyStatus());
}
