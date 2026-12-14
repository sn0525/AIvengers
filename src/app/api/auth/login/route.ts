import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAccessPassword } from '@/lib/auth/config';
import {
  ACCESS_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
} from '@/lib/auth/session';

function safeEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  if (leftBytes.length !== rightBytes.length) return false;
  return timingSafeEqual(leftBytes, rightBytes);
}

function isSecure(request: Request): boolean {
  return (
    request.headers.get('x-forwarded-proto') === 'https' ||
    new URL(request.url).protocol === 'https:'
  );
}

export async function POST(request: Request) {
  const password = getAccessPassword();
  if (!password) {
    return NextResponse.json(
      {
        error: {
          code: 'ACCESS_NOT_CONFIGURED',
          message: 'アクセスパスコードが設定されていません',
        },
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: '入力内容を確認してください' } },
      { status: 400 },
    );
  }
  const input =
    typeof body === 'object' && body !== null
      ? (body as { password?: unknown }).password
      : undefined;
  if (typeof input !== 'string' || !safeEqual(input, password)) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return NextResponse.json(
      { error: { code: 'INVALID_PASSWORD', message: 'パスコードが違います' } },
      { status: 401 },
    );
  }

  const token = await createSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure(request),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
