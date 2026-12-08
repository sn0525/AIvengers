'use client';

import { useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Loader2, Package, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type {
  WorkspaceArtifact,
  WorkspaceArtifactKind,
} from '@/lib/workspace/artifacts-repository';
import { copyText } from '@/lib/utils/clipboard';
import { ConfirmDialog } from './ConfirmDialog';

const KIND_LABEL: Record<WorkspaceArtifactKind, string> = {
  requirements: '要件定義',
  design: '設計メモ',
  minutes: '議事録',
  note: 'その他',
};

const KIND_OPTIONS: WorkspaceArtifactKind[] = [
  'requirements',
  'design',
  'minutes',
  'note',
];

const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function formatDate(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

function readErrorMessage(value: unknown, fallback: string): string {
  if (typeof value !== 'object' || value === null) return fallback;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return fallback;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : fallback;
}

function MarkdownPreview({ content }: { content: string }) {
  return (
    <div className="min-w-0 space-y-2 text-[12.5px] leading-[1.9] text-ink-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h3 className="mt-3 text-[14px] font-bold text-ink first:mt-0">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3 className="mt-3 text-[13px] font-bold text-ink first:mt-0">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h3 className="mt-2.5 text-[12.5px] font-bold text-ink first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-[12.5px] leading-[1.9]">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-bold text-ink">{children}</strong>
          ),
          code: ({ className, children }) => {
            const isBlock =
              typeof className === 'string' && className.includes('language-');
            return (
              <code
                className={cn(
                  'font-mono text-[11px]',
                  isBlock
                    ? 'block'
                    : 'rounded-chip bg-surface-2 px-1 py-0.5',
                )}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-2 overflow-x-auto rounded-panel bg-surface-2 p-3 font-mono text-[11px] leading-[1.7]">
              {children}
            </pre>
          ),
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-blue-ink underline underline-offset-2"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-line bg-surface-2 px-2 py-1 text-left font-medium text-ink-2">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-line px-2 py-1 align-top">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export function ArtifactPanel({
  initialArtifacts,
}: {
  initialArtifacts: WorkspaceArtifact[];
}) {
  const first = initialArtifacts[0] ?? null;
  const [artifacts, setArtifacts] = useState(initialArtifacts);
  const [selectedId, setSelectedId] = useState(first?.id ?? null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(first?.title ?? '');
  const [kind, setKind] = useState<WorkspaceArtifactKind>(
    first?.kind ?? 'note',
  );
  const [content, setContent] = useState(first?.content ?? '');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<WorkspaceArtifact | null>(null);

  const selected =
    artifacts.find((artifact) => artifact.id === selectedId) ?? null;

  const selectArtifact = (artifact: WorkspaceArtifact) => {
    setSelectedId(artifact.id);
    setTitle(artifact.title);
    setKind(artifact.kind);
    setContent(artifact.content);
    setEditing(false);
    setError(null);
    setNotice(null);
  };

  const handleSave = async () => {
    if (!selected) return;
    if (!title.trim() || !content.trim()) {
      setError('タイトルと本文を入力してください');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/workspace/artifacts/${selected.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: title.trim(), kind, content }),
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '成果物を保存できませんでした'));
        return;
      }
      const updated =
        typeof payload === 'object' && payload !== null
          ? (payload as { artifact?: WorkspaceArtifact }).artifact
          : undefined;
      if (!updated) {
        setError('成果物の応答を読み取れませんでした');
        return;
      }
      setArtifacts((current) =>
        current.map((artifact) =>
          artifact.id === updated.id ? updated : artifact,
        ),
      );
      setTitle(updated.title);
      setKind(updated.kind);
      setContent(updated.content);
      setEditing(false);
      setNotice('成果物を保存しました');
    } catch {
      setError('成果物を保存できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/workspace/artifacts/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setError(readErrorMessage(payload, '成果物を削除できませんでした'));
        return;
      }
      const remaining = artifacts.filter(
        (artifact) => artifact.id !== deleteTarget.id,
      );
      setArtifacts(remaining);
      setDeleteTarget(null);
      const next = remaining[0] ?? null;
      setSelectedId(next?.id ?? null);
      setTitle(next?.title ?? '');
      setKind(next?.kind ?? 'note');
      setContent(next?.content ?? '');
      setEditing(false);
      setNotice('成果物を削除しました');
    } catch {
      setError('成果物を削除できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (value: string) => {
    const ok = await copyText(value);
    if (!ok) {
      setError('本文をコピーできませんでした');
      return;
    }
    setNotice('本文をコピーしました');
  };

  return (
    <div>
      {error ? (
        <div role="alert" className="mb-3 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2 text-[11px] text-rose">
          {error}
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="mb-3 rounded-panel border border-teal/30 bg-teal-soft px-3 py-2 text-[11px] text-teal">
          {notice}
        </p>
      ) : null}

      {artifacts.length === 0 ? (
        <section className="rounded-card border border-dashed border-line-2 bg-surface px-5 py-10 text-center">
          <Package size={24} className="mx-auto text-faint" aria-hidden="true" />
          <p className="mt-3 text-[12.5px] font-medium text-ink-2">
            まだ成果物がありません
          </p>
          <p className="mt-1 text-[10px] leading-[1.7] text-muted">
            回答カードの「成果物に保存」から追加できます。
          </p>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside aria-label="成果物一覧">
            <ul className="space-y-1.5">
              {artifacts.map((artifact) => (
                <li key={artifact.id}>
                  <button
                    type="button"
                    onClick={() => selectArtifact(artifact)}
                    aria-current={artifact.id === selectedId ? "true" : undefined}
                    className={cn(
                      "w-full rounded-panel border px-3 py-2 text-left transition-colors",
                      artifact.id === selectedId
                        ? "border-blue bg-blue-soft"
                        : "border-line bg-surface hover:bg-surface-2",
                    )}
                  >
                    <span className="block truncate text-[11px] font-medium text-ink-2">
                      {artifact.title}
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-2 text-[9px] text-muted">
                      <span>{KIND_LABEL[artifact.kind]}</span>
                      <span className="font-mono">
                        {formatDate(artifact.updatedAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section
            aria-label="成果物の詳細"
            className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-card"
          >
            {selected ? (
              <>
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[14px] font-bold text-ink">
                      {selected.title}
                    </h2>
                    <p className="mt-1 text-[9px] text-muted">
                      {KIND_LABEL[selected.kind]} · 更新{" "}
                      {formatDate(selected.updatedAt)}
                      {selected.sourceMessageId ? " · 回答から保存" : ""}
                    </p>
                    {selected.sourceMessageId ? (
                      <Link
                        href={`/#answer-heading-${selected.sourceMessageId}`}
                        className="mt-1 inline-block text-[9px] font-medium text-blue-ink underline underline-offset-2"
                      >
                        元の回答を開く
                      </Link>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing((current) => !current)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2 py-1 text-[9px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
                    >
                      <Pencil size={10} aria-hidden="true" />
                      {editing ? "編集を閉じる" : "編集"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(selected.content)}
                      className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2 py-1 text-[9px] font-medium text-ink-2 hover:bg-surface-2"
                    >
                      <Copy size={10} aria-hidden="true" />
                      コピー
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selected)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 rounded-button border border-rose/30 bg-surface px-2 py-1 text-[9px] font-medium text-rose hover:bg-rose-soft disabled:cursor-not-allowed disabled:text-faint"
                    >
                      <Trash2 size={10} aria-hidden="true" />
                      削除
                    </button>
                  </div>
                </div>
                {editing ? (
                  <div className="mt-4 space-y-3">
                    <label className="block text-[10px] font-medium text-ink-2">
                      タイトル
                      <input
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={200}
                        className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
                      />
                    </label>
                    <label className="block text-[10px] font-medium text-ink-2">
                      種類
                      <select
                        value={kind}
                        onChange={(event) =>
                          setKind(event.target.value as WorkspaceArtifactKind)
                        }
                        className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
                      >
                        {KIND_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {KIND_LABEL[option]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-[10px] font-medium text-ink-2">
                      本文（Markdown）
                      <textarea
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        rows={14}
                        className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-[1.7] text-ink-2 focus:border-blue focus:outline-none"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(false);
                          setTitle(selected.title);
                          setKind(selected.kind);
                          setContent(selected.content);
                        }}
                        disabled={busy}
                        className="rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSave()}
                        disabled={busy || !title.trim() || !content.trim()}
                        className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
                      >
                        {busy ? (
                          <Loader2
                            size={11}
                            className="animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        保存
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-line pt-3">
                    <MarkdownPreview content={selected.content} />
                  </div>
                )}
              </>
            ) : (
              <p className="text-[11px] text-muted">
                左の一覧から成果物を選択してください。
              </p>
            )}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="成果物を削除しますか？"
        description={
          deleteTarget
            ? `「${deleteTarget.title}」を削除します。この操作は取り消せません。`
            : ""
        }
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
