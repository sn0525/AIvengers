import { NextResponse, type NextRequest } from 'next/server';
import { isAccessAuthConfigured } from '@/lib/auth/config';
import { ACCESS_COOKIE, verifySessionToken } from '@/lib/auth/session';

const PUBLIC_PATHS = new Set([
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
]);

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

function apiError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  if (!isAccessAuthConfigured()) {
    if (pathname.startsWith('/api/')) {
      return apiError(
        503,
        'ACCESS_NOT_CONFIGURED',
        'アクセスパスコードが設定されていません',
      );
    }
    const login = request.nextUrl.clone();
    login.pathname = '/login';
    login.search = '?error=config';
    return NextResponse.redirect(login);
  }

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (token && (await verifySessionToken(token))) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    return apiError(401, 'UNAUTHORIZED', 'ログインが必要です');
  }

  const login = request.nextUrl.clone();
  login.pathname = '/login';
  const next = `${pathname}${search}`;
  login.search = `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)',
  ],
};
