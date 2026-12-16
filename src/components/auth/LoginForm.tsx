'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';

function safeNextPath(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          typeof (payload as { error?: { message?: unknown } }).error?.message ===
            'string'
            ? (payload as { error: { message: string } }).error.message
            : 'ログインできませんでした';
        setError(message);
        return;
      }
      router.replace(safeNextPath(nextPath));
      router.refresh();
    } catch {
      setError('ログインできませんでした');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="block text-[11px] font-semibold text-ink-2">
        アクセスパスコード
        <div className="mt-1.5 flex items-center rounded-button border border-line bg-surface-2 focus-within:border-blue focus-within:ring-2 focus-within:ring-blue/15">
          <input
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
            autoComplete="current-password"
            placeholder="共有されたパスコード"
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-[13px] text-ink outline-none"
          />
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            aria-label={show ? 'パスコードを隠す' : 'パスコードを表示'}
            className="px-2.5 text-muted hover:text-ink-2"
          >
            {show ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </label>

      {error ? (
        <p role="alert" className="rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !password}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-button bg-blue px-3 py-2.5 text-[11px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
      >
        {busy ? (
          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
        ) : (
          <LogIn size={13} aria-hidden="true" />
        )}
        {busy ? '確認中…' : '開く'}
      </button>
    </form>
  );
}
