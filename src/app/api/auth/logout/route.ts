import { NextResponse } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/auth/session';

function logout(request: Request): NextResponse {
  const host = request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') ?? 'http';
  const base = host ? `${proto}://${host}` : request.url;
  const response = NextResponse.redirect(new URL('/login', base));
  response.cookies.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  return logout(request);
}

export async function POST(request: Request) {
  return logout(request);
}
