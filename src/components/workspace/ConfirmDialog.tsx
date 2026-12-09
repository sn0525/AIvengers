'use client';

import { useFocusTrap } from '@/hooks/useFocusTrap';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = '削除する',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useFocusTrap({
    open,
    onClose: () => {
      if (!busy) onCancel();
    },
  });
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        aria-busy={busy}
        tabIndex={-1}
        className="w-full max-w-sm rounded-card border border-line bg-surface p-4 shadow-pop"
      >
        <h2
          id="confirm-dialog-title"
          className="text-[13px] font-bold text-ink"
        >
          {title}
        </h2>
        <p
          id="confirm-dialog-description"
          className="mt-2 text-[11px] leading-[1.8] text-muted"
        >
          {description}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            data-autofocus
            onClick={onCancel}
            disabled={busy}
            className="rounded-button border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-button bg-rose px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-rose/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? '処理中…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
