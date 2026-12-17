import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  clearProviderSettings,
  getAiSettingsStatus,
  initializeStoredApiKey,
  saveProviderSettings,
  testProviderConnection,
} from '@/lib/ai/api-key-store';
import { AI_PROVIDER_IDS, isAiProviderId } from '@/lib/ai/providers';
import { isLocalRequestHeaders } from '@/lib/security/local-request';

const saveSchema = z.object({
  provider: z.enum(AI_PROVIDER_IDS),
  apiKey: z.string().trim().max(512).optional(),
  baseUrl: z.string().trim().max(500).optional(),
  model: z.string().trim().max(200).optional(),
  testOnly: z.boolean().optional(),
});

// 旧形式（{ apiKey } のみ）との互換用
const legacySaveSchema = z.object({
  apiKey: z.string().trim().min(16).max(512),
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
  return NextResponse.json(await getAiSettingsStatus());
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
  let input: z.infer<typeof saveSchema>;
  if (parsed.success) {
    input = parsed.data;
  } else {
    const legacy = legacySaveSchema.safeParse(body);
    if (!legacy.success) {
      return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
    }
    await initializeStoredApiKey();
    const status = await getAiSettingsStatus();
    input = {
      provider: status.activeProvider,
      apiKey: legacy.data.apiKey,
    };
  }

  const test = await testProviderConnection({
    provider: input.provider,
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    model: input.model,
  });
  if (!test.ok) {
    return jsonError(400, 'AI_KEY_TEST_FAILED', test.message);
  }

  if (input.testOnly) {
    return NextResponse.json({ ok: true, message: test.message });
  }

  try {
    await saveProviderSettings({
      provider: input.provider,
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
      model: input.model,
    });
  } catch (error) {
    console.error('ai settings: save failed', error);
    const message =
      error instanceof Error
        ? error.message
        : 'AI 接続設定を保存できませんでした';
    return jsonError(400, 'VALIDATION_ERROR', message);
  }

  return NextResponse.json(await getAiSettingsStatus());
}

export async function DELETE(request: Request) {
  await connection();
  const denied = localOnly(request);
  if (denied) return denied;

  const url = new URL(request.url);
  const providerParam = url.searchParams.get('provider');
  if (providerParam !== null && !isAiProviderId(providerParam)) {
    return jsonError(400, 'VALIDATION_ERROR', '不正なプロバイダ指定です');
  }

  try {
    await clearProviderSettings(
      providerParam && isAiProviderId(providerParam) ? providerParam : undefined,
    );
  } catch (error) {
    console.error('ai settings: clear failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'AI 接続設定を削除できませんでした');
  }
  return NextResponse.json(await getAiSettingsStatus());
}
