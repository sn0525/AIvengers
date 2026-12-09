'use client';

import { useState } from 'react';
import { FileText, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { WorkspaceContextDocument } from '@/lib/workspace/repository';
import { cn } from '@/lib/utils/cn';
import { ConfirmDialog } from './ConfirmDialog';

const MAX_CONTENT_BYTES = 2 * 1024 * 1024;

const KIND_LABEL: Record<WorkspaceContextDocument['kind'], string> = {
  md: 'Markdown',
  txt: 'テキスト',
  paste: '貼り付け',
};

const STATUS_LABEL: Record<
  WorkspaceContextDocument['status'],
  string
> = {
  processing: '処理中',
  ready: '準備完了',
  failed: '失敗',
};

const STATUS_CLASS: Record<
  WorkspaceContextDocument['status'],
  string
> = {
  processing: 'bg-blue-soft text-blue-ink',
  ready: 'bg-teal-soft text-teal',
  failed: 'bg-rose-soft text-rose',
};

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

function toDocument(value: unknown): WorkspaceContextDocument | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.projectId !== 'string' ||
    typeof record.title !== 'string' ||
    (record.kind !== 'md' &&
      record.kind !== 'txt' &&
      record.kind !== 'paste') ||
    typeof record.charCount !== 'number' ||
    typeof record.chunkCount !== 'number' ||
    typeof record.hasEmbedding !== 'boolean' ||
    (record.status !== 'processing' &&
      record.status !== 'ready' &&
      record.status !== 'failed') ||
    typeof record.createdAt !== 'string'
  ) {
    return null;
  }
  return {
    id: record.id,
    projectId: record.projectId,
    title: record.title,
    kind: record.kind,
    charCount: record.charCount,
    chunkCount: record.chunkCount,
    hasEmbedding: record.hasEmbedding,
    status: record.status,
    error: typeof record.error === 'string' ? record.error : null,
    createdAt: record.createdAt,
  };
}

export function LibraryWorkspace({
  initialDocuments,
}: {
  initialDocuments: WorkspaceContextDocument[];
}) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [showForm, setShowForm] = useState(initialDocuments.length === 0);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<WorkspaceContextDocument['kind']>('md');
  const [content, setContent] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<WorkspaceContextDocument | null>(null);

  const resetForm = () => {
    setTitle('');
    setKind('md');
    setContent('');
    setFileError(null);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    if (file.size > MAX_CONTENT_BYTES) {
      setFileError('ファイルは 2MB 以内にしてください');
      return;
    }
    const text = await file.text();
    if (new TextEncoder().encode(text).length > MAX_CONTENT_BYTES) {
      setFileError('ファイルは 2MB 以内にしてください');
      return;
    }
    setTitle((current) => current || file.name);
    setKind(file.name.toLowerCase().endsWith('.txt') ? 'txt' : 'md');
    setContent(text);
    setShowForm(true);
  };

  const handleCreate = async () => {
    if (!title.trim() || !content.trim()) {
      setError('タイトルと本文を入力してください');
      return;
    }
    if (new TextEncoder().encode(content).length > MAX_CONTENT_BYTES) {
      setError('資料は 2MB 以内にしてください');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/workspace/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), kind, content }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '資料を追加できませんでした'));
        return;
      }
      const rawDocument =
        typeof payload === 'object' && payload !== null
          ? (payload as { document?: unknown }).document
          : null;
      const document = toDocument(rawDocument);
      if (!document) {
        setError('資料の応答を読み取れませんでした');
        return;
      }
      setDocuments((current) => [document, ...current]);
      setNotice(`「${document.title}」を追加しました`);
      resetForm();
      setShowForm(false);
    } catch {
      setError('資料を追加できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const handleReindex = async (document: WorkspaceContextDocument) => {
    setActionId(document.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/workspace/documents/${document.id}/reindex`,
        { method: 'POST' },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '再インデックスに失敗しました'));
        return;
      }
      const rawDocument =
        typeof payload === 'object' && payload !== null
          ? (payload as { document?: unknown }).document
          : null;
      const updated = toDocument(rawDocument);
      if (!updated) {
        setError('再インデックスの応答を読み取れませんでした');
        return;
      }
      setDocuments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setNotice(`「${updated.title}」を再インデックスしました`);
    } catch {
      setError('再インデックスに失敗しました');
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setActionId(deleteTarget.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/workspace/documents/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setError(readErrorMessage(payload, '資料を削除できませんでした'));
        return;
      }
      setDocuments((current) =>
        current.filter((item) => item.id !== deleteTarget.id),
      );
      setNotice(`「${deleteTarget.title}」を削除しました`);
      setDeleteTarget(null);
    } catch {
      setError('資料を削除できませんでした');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div
      aria-busy={busy}
      className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-ink">資料ライブラリ</h2>
          <p className="mt-1 text-[11px] text-muted">
            RAG の検索対象を管理します。2MB までの md / txt / 貼り付けに対応しています。
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowForm((current) => !current);
            setFileError(null);
          }}
          className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink"
        >
          <Plus size={12} aria-hidden="true" />
          資料を追加
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2 text-[11px] text-rose"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-3 rounded-panel border border-teal/30 bg-teal-soft px-3 py-2 text-[11px] text-teal"
        >
          {notice}
        </p>
      ) : null}

      {showForm ? (
        <section
          aria-labelledby="library-add-heading"
          className="mt-4 rounded-card border border-line bg-surface p-4 shadow-card"
        >
          <h3 id="library-add-heading" className="text-[13px] font-bold text-ink">
            資料を追加
          </h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="block text-[10px] font-medium text-ink-2">
              タイトル
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
                placeholder="例: 要件定義メモ"
              />
            </label>
            <label className="block text-[10px] font-medium text-ink-2">
              種類
              <select
                value={kind}
                onChange={(event) =>
                  setKind(event.target.value as WorkspaceContextDocument['kind'])
                }
                className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
              >
                <option value="md">Markdown</option>
                <option value="txt">テキスト</option>
                <option value="paste">貼り付け</option>
              </select>
            </label>
          </div>
          <label className="mt-3 block text-[10px] font-medium text-ink-2">
            ファイルから読み込む（md / txt、2MB まで）
            <input
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = '';
              }}
              className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] text-muted file:mr-2 file:rounded-button file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-[10px] file:text-ink-2"
            />
          </label>
          {fileError ? (
            <p className="mt-2 text-[10px] text-rose">{fileError}</p>
          ) : null}
          <label className="mt-3 block text-[10px] font-medium text-ink-2">
            本文
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={8}
              className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 font-mono text-[11px] leading-[1.7] text-ink-2 focus:border-blue focus:outline-none"
              placeholder="# 見出し&#10;&#10;本文を貼り付けます"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[9px] text-muted">
              {new TextEncoder().encode(content).length.toLocaleString()} / 2,097,152 bytes
            </span>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              disabled={busy}
              className="ml-auto rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={busy || !title.trim() || !content.trim()}
              className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : null}
              {busy ? '取り込み中…' : '取り込む'}
            </button>
          </div>
        </section>
      ) : null}

      {documents.length === 0 ? (
        <section className="mt-5 rounded-card border border-dashed border-line-2 bg-surface px-5 py-10 text-center">
          <FileText
            size={24}
            className="mx-auto text-faint"
            aria-hidden="true"
          />
          <p className="mt-3 text-[12.5px] font-medium text-ink-2">
            まだ資料がありません
          </p>
          <p className="mt-1 text-[10px] leading-[1.7] text-muted">
            仕様書・議事録・README を追加すると、回答に根拠が付きます。
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink"
          >
            <Plus size={12} aria-hidden="true" />
            最初の資料を追加
          </button>
        </section>
      ) : (
        <section className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[11px] font-bold text-ink">資料一覧</h2>
            <span className="text-[9px] text-muted">
              {documents.length} 件 · 合計{' '}
              {documents.reduce(
                (sum, document) => sum + document.chunkCount,
                0,
              )}{' '}
              chunks
            </span>
          </div>
          <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <caption className="sr-only">
                登録されている資料の一覧
              </caption>
              <thead>
                <tr className="border-b border-line bg-surface-2 text-[9px] text-muted">
                  <th className="px-3 py-2 font-medium">タイトル</th>
                  <th className="px-3 py-2 font-medium">種類</th>
                  <th className="px-3 py-2 font-medium">文字数</th>
                  <th className="px-3 py-2 font-medium">chunks</th>
                  <th className="px-3 py-2 font-medium">embedding</th>
                  <th className="px-3 py-2 font-medium">状態</th>
                  <th className="px-3 py-2 font-medium">登録日</th>
                  <th className="px-3 py-2 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => (
                  <tr
                    key={document.id}
                    id={`document-${document.id}`}
                    className="border-b border-line last:border-b-0 hover:bg-surface-2/60"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-start gap-2">
                        <FileText
                          size={13}
                          className="mt-0.5 shrink-0 text-muted"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block max-w-[280px] truncate text-[11px] font-medium text-ink-2">
                            {document.title}
                          </span>
                          {document.error ? (
                            <span className="mt-0.5 block text-[9px] text-rose">
                              {document.error}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[10px] text-muted">
                      {KIND_LABEL[document.kind]}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-ink-2">
                      {document.charCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-ink-2">
                      {document.chunkCount}
                    </td>
                    <td className="px-3 py-2.5 text-[10px]">
                      {document.hasEmbedding ? (
                        <span className="text-teal">あり</span>
                      ) : (
                        <span className="text-amber">
                          なし（語彙検索のみ）
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-chip px-1.5 py-0.5 text-[9px] font-medium',
                          STATUS_CLASS[document.status],
                        )}
                      >
                        {document.status === 'processing' ? (
                          <Loader2
                            size={9}
                            className="animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        {STATUS_LABEL[document.status]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[9px] text-muted">
                      {formatDate(document.createdAt)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void handleReindex(document)}
                          disabled={
                            actionId !== null ||
                            document.status === 'processing'
                          }
                          aria-label={`${document.title}を再インデックス`}
                          className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2 py-1 text-[9px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
                        >
                          <RefreshCw
                            size={10}
                            className={cn(
                              actionId === document.id && 'animate-spin',
                            )}
                            aria-hidden="true"
                          />
                          再インデックス
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(document)}
                          disabled={actionId !== null}
                          aria-label={`${document.title}を削除`}
                          className="inline-flex items-center gap-1 rounded-button border border-rose/30 bg-surface px-2 py-1 text-[9px] font-medium text-rose hover:bg-rose-soft disabled:cursor-not-allowed disabled:text-faint"
                        >
                          <Trash2 size={10} aria-hidden="true" />
                          削除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="資料を削除しますか？"
        description={
          deleteTarget
            ? `「${deleteTarget.title}」を削除します。引用済みの回答は引用文を保持しますが、原文は表示できなくなります。`
            : ''
        }
        busy={
          busy ||
          (deleteTarget !== null && actionId === deleteTarget.id)
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
