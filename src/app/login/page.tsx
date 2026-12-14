import { connection } from 'next/server';
import { Boxes, LockKeyhole, ShieldAlert } from 'lucide-react';
import { LoginForm } from '@/components/auth/LoginForm';
import { isAccessAuthConfigured } from '@/lib/auth/config';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const configured = isAccessAuthConfigured();
  const nextPath =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : '/';

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper px-5 py-10">
      <div className="w-full max-w-md rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[11px] bg-blue text-surface">
            <Boxes size={18} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[15px] font-bold leading-none tracking-tight">AIvengers</p>
            <p className="mt-1 text-[8px] font-semibold tracking-[0.16em] text-muted">
              STUDENT SUPPORT
            </p>
          </div>
        </div>

        <div className="mt-8 flex size-10 items-center justify-center rounded-button bg-blue-soft text-blue">
          <LockKeyhole size={18} aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-[22px] font-bold tracking-tight text-ink">
          アクセスを制限しています
        </h1>
        <p className="mt-1 text-[11px] leading-[1.9] text-muted">
          共有されたパスコードを入力してください。
        </p>

        {!configured ? (
          <div className="mt-5 rounded-panel border border-amber/30 bg-amber-soft p-3.5 text-[10.5px] leading-[1.8] text-amber">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert size={13} aria-hidden="true" />
              アクセスパスコードが未設定です
            </p>
            <p className="mt-1">
              サーバーの `.env.local` に `APP_ACCESS_PASSWORD` を設定して再起動してください。
            </p>
          </div>
        ) : params.error === 'config' ? (
          <p className="mt-5 rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
            アクセス設定を確認してください。
          </p>
        ) : (
          <LoginForm nextPath={nextPath} />
        )}

        <p className="mt-5 text-[9px] leading-[1.7] text-muted">
          この画面は GitHub で共有した関係者向けです。パスコードを第三者に転送しないでください。
        </p>
      </div>
    </main>
  );
}
