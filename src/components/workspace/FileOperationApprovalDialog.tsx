'use client';

import { FilePlus2, FileX2, Loader2, ShieldAlert, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type { ProjectFileOperation } from '@/lib/workspace/file-types';

export function FileOperationApprovalDialog({
  operations,
  summary,
  busy,
  error,
  onCancel,
  onApprove,
}: {
  operations: ProjectFileOperation[];
  summary: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onApprove: (remember: boolean) => void;
}) {
  const dialogRef = useFocusTrap({
    open: true,
    onClose: () => {
      if (!busy) onCancel();
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4 py-6"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="file-approval-title"
        aria-describedby="file-approval-description"
        aria-busy={busy}
        tabIndex={-1}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-card border border-line bg-surface shadow-pop"
      >
        <header className="flex items-start gap-3 border-b border-line px-4 py-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-button bg-amber-soft text-amber">
            <ShieldAlert size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="file-approval-title"
              className="text-[14px] font-bold text-ink"
            >
              AIがファイルを変更しようとしています
            </h2>
            <p
              id="file-approval-description"
              className="mt-0.5 text-[10px] leading-[1.7] text-muted"
            >
              {summary || '変更内容を確認してから許可してください。'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!busy) onCancel();
            }}
            aria-label="閉じる"
            disabled={busy}
            className="inline-flex size-7 items-center justify-center rounded-button text-muted hover:bg-surface-2 hover:text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <ul className="space-y-2">
            {operations.map((operation, index) => (
              <li
                key={`${operation.action}-${operation.path}-${index}`}
                className="rounded-panel border border-line bg-surface-2 p-3"
              >
                <div className="flex items-start gap-2">
                  <span
                    className={
                      operation.action === 'delete'
                        ? 'mt-0.5 text-rose'
                        : 'mt-0.5 text-blue'
                    }
                  >
                    {operation.action === 'delete' ? (
                      <FileX2 size={15} aria-hidden="true" />
                    ) : (
                      <FilePlus2 size={15} aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold text-muted">
                      {operation.action === 'delete' ? '削除' : '作成・上書き'}
                    </p>
                    <p className="break-all font-mono text-[11px] text-ink">
                      {operation.path}
                    </p>
                    {operation.action === 'write' ? (
                      <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-button border border-line bg-surface p-2 font-mono text-[10px] leading-[1.7] text-ink-2">
                        {operation.content || '（空のファイル）'}
                      </pre>
                    ) : (
                      <p className="mt-1 text-[10px] text-rose">
                        このファイルを削除します。
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-panel bg-rose-soft px-3 py-2 text-[10px] text-rose"
            >
              {error}
            </p>
          ) : null}
        </div>

        <footer className="border-t border-line px-4 py-3">
          <p className="mb-2 text-[9px] leading-[1.7] text-muted">
            「常に許可」にすると、このプロジェクトのAIファイル操作は次回から確認なしで実行されます。ファイルページから解除できます。
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (!busy) onCancel();
              }}
              disabled={busy}
              className="rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => onApprove(true)}
              disabled={busy}
              className="rounded-button border border-amber/40 bg-amber-soft px-3 py-1.5 text-[10px] font-medium text-amber disabled:cursor-not-allowed disabled:opacity-60"
            >
              常に許可
            </button>
            <button
              type="button"
              data-autofocus
              onClick={() => onApprove(false)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-semibold text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : null}
              {busy ? '適用中…' : '今回だけ許可'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
