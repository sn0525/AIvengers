'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { WorkspaceArtifactKind } from '@/lib/workspace/artifacts-repository';
import type { WorkspaceDecisionStatus } from '@/lib/workspace/decisions';
import { cn } from '@/lib/utils/cn';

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

const STATUS_LABEL: Record<WorkspaceDecisionStatus, string> = {
  proposed: '提案',
  agreed: '合意',
  rejected: '却下',
};

function readErrorMessage(value: unknown, fallback: string): string {
  if (typeof value !== 'object' || value === null) return fallback;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return fallback;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : fallback;
}

function decisionDraft(content: string): string {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const first =
    paragraphs.find((paragraph) => !paragraph.startsWith('#')) ??
    paragraphs[0] ??
    '';
  return first
    .replace(/^#+\s*/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .slice(0, 300);
}

export function AnswerSaveDialog({
  mode,
  sourceMessageId,
  content,
  expertLabel,
  onClose,
}: {
  mode: 'artifact' | 'decision';
  sourceMessageId: string;
  content: string;
  expertLabel: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(
    mode === 'artifact' ? `${expertLabel} AI の回答` : '',
  );
  const [kind, setKind] = useState<WorkspaceArtifactKind>('design');
  const [body, setBody] = useState(
    mode === 'decision' ? decisionDraft(content) : content,
  );
  const [rationale, setRationale] = useState('');
  const [status, setStatus] = useState<WorkspaceDecisionStatus>('proposed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dialogRef = useFocusTrap({
    open: true,
    onClose: () => {
      if (!busy) onClose();
    },
  });

  const handleSave = async () => {
    if (mode === 'artifact' && !title.trim()) {
      setError('タイトルを入力してください');
      return;
    }
    if (mode === 'decision' && !body.trim()) {
      setError('本文を入力してください');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const endpoint =
        mode === 'artifact'
          ? '/api/workspace/artifacts'
          : '/api/workspace/decisions';
      const payload =
        mode === 'artifact'
          ? { title: title.trim(), kind, content, sourceMessageId }
          : {
              body: body.trim(),
              rationale: rationale.trim(),
              status,
              sourceMessageId,
            };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setError(
          readErrorMessage(
            result,
            mode === 'artifact'
              ? '成果物を保存できませんでした'
              : '決定事項を保存できませんでした',
          ),
        );
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError(
        mode === 'artifact'
          ? '成果物を保存できませんでした'
          : '決定事項を保存できませんでした',
      );
    } finally {
      setBusy(false);
    }
  };

  const heading = mode === 'artifact' ? '成果物に保存' : '決定にする';
  const savedHref =
    mode === 'artifact' ? '/artifacts' : '/artifacts?tab=decisions';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="answer-save-title"
        aria-busy={busy}
        tabIndex={-1}
        className="w-full max-w-lg rounded-card border border-line bg-surface p-4 shadow-pop"
      >
        <div className="flex items-center gap-2">
          <h2 id="answer-save-title" className="text-[14px] font-bold text-ink">
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="閉じる"
            className="ml-auto rounded-button p-1 text-muted hover:bg-surface-2 hover:text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        {saved ? (
          <div className="mt-4">
            <p role="status" className="text-[12px] font-medium text-teal">
              保存しました。
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Link
                href={savedHref}
                className="rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
              >
                一覧で確認
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink"
              >
                閉じる
              </button>
            </div>
          </div>
        ) : (
          <>
            {mode === 'artifact' ? (
              <>
                <label className="mt-4 block text-[10px] font-medium text-ink-2">
                  タイトル
                  <input
                    data-autofocus
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={200}
                    className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40"
                  />
                </label>
                <label className="mt-3 block text-[10px] font-medium text-ink-2">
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
                <p className="mt-3 rounded-panel bg-surface-2 px-3 py-2 text-[10px] leading-[1.7] text-muted">
                  回答本文をそのまま保存します。保存後に /artifacts で編集できます。
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-[10px] text-muted">
                  コードは保存時に D-01 から自動採番されます。回答の冒頭を下書きとして入れています。
                </p>
                <label className="mt-3 block text-[10px] font-medium text-ink-2">
                  本文
                  <textarea
                    data-autofocus
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    rows={6}
                    className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] leading-[1.8] text-ink focus:border-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40"
                  />
                </label>
                <label className="mt-3 block text-[10px] font-medium text-ink-2">
                  理由
                  <textarea
                    value={rationale}
                    onChange={(event) => setRationale(event.target.value)}
                    rows={2}
                    className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] text-ink focus:border-blue focus:outline-none"
                  />
                </label>
                <label className="mt-3 block text-[10px] font-medium text-ink-2">
                  状態
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as WorkspaceDecisionStatus)
                    }
                    className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
                  >
                    {(['proposed', 'agreed', 'rejected'] as const).map(
                      (value) => (
                        <option key={value} value={value}>
                          {STATUS_LABEL[value]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </>
            )}

            {error ? (
              <p role="alert" className="mt-3 text-[10px] text-rose">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={
                  busy ||
                  (mode === 'artifact' ? !title.trim() : !body.trim())
                }
                aria-busy={busy}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink',
                  'disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint',
                )}
              >
                {busy ? (
                  <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                ) : null}
                保存
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
