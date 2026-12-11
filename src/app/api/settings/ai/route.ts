import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  clearStoredApiKey,
  getAiKeyStatus,
  initializeStoredApiKey,
  setStoredApiKey,
  testApiKey,
} from '@/lib/ai/api-key-store';
import { isLocalRequestHeaders } from '@/lib/security/local-request';

const saveSchema = z.object({
  apiKey: z.string().trim().min(16).max(300),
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
    return jsonError(400, 'VALIDATION_ERROR', 'API キーを確認してください');
  }

  const test = await testApiKey(parsed.data.apiKey);
  if (!test.ok) {
    return jsonError(400, 'AI_KEY_TEST_FAILED', test.message);
  }

  try {
    await setStoredApiKey(parsed.data.apiKey);
  } catch (error) {
    console.error('ai settings: save failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'API キーを保存できませんでした');
  }

  return NextResponse.json(await getAiKeyStatus());
}

export async function DELETE(request: Request) {
  await connection();
  const denied = localOnly(request);
  if (denied) return denied;
  try {
    await clearStoredApiKey();
  } catch (error) {
    console.error('ai settings: clear failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'API キーを削除できませんでした');
  }
  return NextResponse.json(await getAiKeyStatus());
}
