'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Save, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/workspace/ConfirmDialog';
import type { WorkspaceContextProject } from '@/lib/workspace/repository';

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

export function ProjectSettingsForm({
  project,
}: {
  project: WorkspaceContextProject;
}) {
  const router = useRouter();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/workspace/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? 'プロジェクトを更新できませんでした');
        return;
      }
      setNotice('プロジェクトを更新しました');
      router.refresh();
    } catch {
      setError('プロジェクトを更新できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/workspace/projects/${project.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setError(readError(payload) ?? 'プロジェクトを削除できませんでした');
        return;
      }
      router.push('/');
      router.refresh();
    } catch {
      setError('プロジェクトを削除できませんでした');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10 sm:px-8">
      <Link
        href={`/projects/${project.id}?expert=team&mode=free&ref=none`}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink-2"
      >
        <ArrowLeft size={13} aria-hidden="true" />
        開発室へ戻る
      </Link>

      <div className="mt-5 rounded-card border border-line bg-surface p-6 shadow-card">
        <h1 className="text-[22px] font-bold tracking-tight text-ink">
          プロジェクト設定
        </h1>
        <p className="mt-1 text-[11px] leading-[1.8] text-muted">
          プロジェクト名と概要を変更できます。
        </p>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="block text-[11px] font-semibold text-ink-2">
            プロジェクト名
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
            />
          </label>
          <label className="block text-[11px] font-semibold text-ink-2">
            概要
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={4}
              className="mt-1.5 w-full resize-y rounded-button border border-line bg-surface-2 px-3 py-2 text-[12.5px] leading-[1.8] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
            />
          </label>

          {error ? (
            <p role="alert" className="rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="rounded-panel bg-teal-soft px-3 py-2 text-[11px] text-teal">
              {notice}
            </p>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={12} aria-hidden="true" />
              )}
              {busy ? '保存中…' : '変更を保存'}
            </button>
          </div>
        </form>
      </div>

      <div className="mt-4 rounded-card border border-rose/30 bg-surface p-6 shadow-card">
        <h2 className="text-[13px] font-bold text-rose">プロジェクトを削除</h2>
        <p className="mt-1 text-[10.5px] leading-[1.8] text-muted">
          このプロジェクトに含まれる会話・資料・決定事項・成果物・工程もすべて削除されます。元に戻せません。
        </p>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          disabled={deleting}
          className="mt-3 inline-flex items-center gap-1.5 rounded-button border border-rose/30 bg-rose-soft px-3 py-2 text-[10px] font-medium text-rose hover:bg-rose/10 disabled:cursor-not-allowed disabled:text-faint"
        >
          <Trash2 size={12} aria-hidden="true" />
          プロジェクトを削除
        </button>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="プロジェクトを削除しますか？"
        description={`「${project.name}」と、その会話・資料・成果物をすべて削除します。この操作は取り消せません。`}
        confirmLabel="削除する"
        busy={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
