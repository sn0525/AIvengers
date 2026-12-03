'use client';

// DB接続の確認用ページ(#1783)。/db-check を開くと、DBの専門AI一覧を表示する。
// 確認が済んだら、このページは削除してよい。

import { useEffect, useState } from 'react';

type Specialist = {
  id: string;
  code: string;
  name: string;
  roleDescription: string | null;
};

type ApiError = { code: string; message: string; retryable: boolean };

type State =
  | { status: 'loading' }
  | { status: 'ok'; specialists: Specialist[] }
  | { status: 'error'; error: ApiError };

const NETWORK_ERROR: ApiError = {
  code: 'NETWORK_ERROR',
  message: 'サーバーに接続できませんでした。もう一度お試しください',
  retryable: true,
};

export default function DbCheckPage() {
  const [state, setState] = useState<State>({ status: 'loading' });
  // 「再試行」を押すたびに増やして、取得をやり直す。
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false; // 画面を離れたあとに届いた結果は使わない

    fetch('/api/specialists', { cache: 'no-store' })
      .then(async (res) => ({ ok: res.ok, body: await res.json() }))
      .then(({ ok, body }) => {
        if (ignore) return;
        if (!ok) {
          setState({
            status: 'error',
            error: body.error ?? {
              code: 'UNKNOWN',
              message: '取得に失敗しました',
              retryable: true,
            },
          });
          return;
        }
        setState({ status: 'ok', specialists: body.specialists });
      })
      .catch(() => {
        if (ignore) return;
        setState({ status: 'error', error: NETWORK_ERROR });
      });

    return () => {
      ignore = true;
    };
  }, [attempt]);

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="mb-1 text-xl font-bold">DB接続の確認</h1>
      <p className="mb-6 text-sm text-gray-500">
        データベースの専門AI一覧を、API経由で表示します。
      </p>

      {state.status === 'loading' && <p>読み込み中…</p>}

      {state.status === 'error' && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-4 text-red-800">
          <p className="mb-1 font-semibold">{state.error.message}</p>
          <p className="mb-3 text-xs">エラーコード: {state.error.code}</p>
          {state.error.retryable && (
            <button
              type="button"
              className="rounded bg-red-700 px-3 py-1 text-white"
              onClick={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            >
              再試行
            </button>
          )}
        </div>
      )}

      {state.status === 'ok' && (
        <ul className="space-y-3">
          {state.specialists.map((s) => (
            <li key={s.id} className="rounded border border-gray-300 p-3">
              <p className="font-semibold">
                {s.name} <span className="text-xs font-normal text-gray-500">({s.code})</span>
              </p>
              <p className="text-sm text-gray-600">{s.roleDescription ?? '(説明なし)'}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}