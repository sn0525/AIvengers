'use client';

import { RotateCcw } from 'lucide-react';

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      role="alert"
      className="flex min-h-dvh items-center justify-center bg-paper px-4 py-10 sm:px-6"
    >
      <div className="w-full max-w-[520px] rounded-card border border-line bg-surface p-6 text-center shadow-card sm:p-8">
        <span
          className="mx-auto flex size-10 items-center justify-center rounded-button bg-rose-soft text-rose"
          aria-hidden="true"
        >
          <RotateCcw size={18} />
        </span>
        <h1 className="mt-3 text-[19px] font-bold leading-[1.4] text-ink">
          読み込みに失敗しました
        </h1>
        <p className="mt-2 text-[12.5px] leading-[1.9] text-muted">
          データベースに接続できない可能性があります。時間をおいて、もう一度お試しください。
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex items-center gap-1.5 rounded-button bg-blue px-4 py-2 text-[11px] font-medium text-surface transition-colors hover:bg-blue-ink"
        >
          <RotateCcw size={13} aria-hidden="true" />
          再試行
        </button>
      </div>
    </main>
  );
}
