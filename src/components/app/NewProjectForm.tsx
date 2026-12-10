'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

export function NewProjectForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? 'プロジェクトを作成できませんでした');
        return;
      }
      const project =
        typeof payload === 'object' && payload !== null
          ? (payload as { project?: { id?: unknown } }).project
          : null;
      const id =
        project &&
        typeof project === 'object' &&
        typeof (project as { id?: unknown }).id === 'string'
          ? (project as { id: string }).id
          : null;
      if (!id) {
        setError('プロジェクトの応答を読み取れませんでした');
        return;
      }
      router.push(`/projects/${id}?expert=team&mode=free&ref=none`);
    } catch {
      setError('プロジェクトを作成できませんでした');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10 sm:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink-2"
      >
        <ArrowLeft size={13} aria-hidden="true" />
        プロジェクト一覧へ戻る
      </Link>

      <div className="mt-5 rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex size-10 items-center justify-center rounded-button bg-blue-soft text-blue">
          <Plus size={18} aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-[22px] font-bold tracking-tight text-ink">
          新しいプロジェクト
        </h1>
        <p className="mt-1 text-[11px] leading-[1.8] text-muted">
          プロジェクト名と概要を入力してください。5 つの開発工程が自動で作成されます。
        </p>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="block text-[11px] font-semibold text-ink-2">
            プロジェクト名
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoFocus
              placeholder="例: 研究室ゼミ予約システム"
              className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
            />
          </label>
          <label className="block text-[11px] font-semibold text-ink-2">
            概要（任意）
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="何を作るか、誰のためのプロジェクトかを書いてください"
              className="mt-1.5 w-full resize-y rounded-button border border-line bg-surface-2 px-3 py-2 text-[12.5px] leading-[1.8] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
            />
          </label>

          {error ? (
            <p role="alert" className="rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Link
              href="/"
              className="rounded-button border border-line bg-surface px-3 py-2 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              キャンセル
            </Link>
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus size={12} aria-hidden="true" />
              )}
              {busy ? '作成中…' : '作成して開発室へ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
