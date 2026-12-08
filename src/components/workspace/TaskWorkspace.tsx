'use client';

import { useState } from 'react';
import { Download, Loader2, Wand2 } from 'lucide-react';
import {
  TaskBreakdownSchema,
  ticketsToCsv,
  ticketsToMarkdown,
  type TaskTicket,
} from '@/lib/workspace/task-breakdown';
import { copyText } from '@/lib/utils/clipboard';

export type TaskSource = {
  id: string;
  expertId: string | null;
  createdAt: string;
};

const PRIORITY_LABEL: Record<TaskTicket['priority'], string> = {
  high: '高',
  medium: '中',
  low: '低',
};

const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function readErrorMessage(value: unknown, fallback: string): string {
  if (typeof value !== 'object' || value === null) return fallback;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return fallback;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : fallback;
}

function updateAt<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, itemIndex) => (itemIndex === index ? value : item));
}

export function TaskWorkspace({
  sources,
  initialMessageId,
}: {
  sources: TaskSource[];
  initialMessageId?: string;
}) {
  const initialSelected =
    initialMessageId && sources.some((source) => source.id === initialMessageId)
      ? initialMessageId
      : (sources[0]?.id ?? '');
  const [selectedId, setSelectedId] = useState(initialSelected);
  const [tickets, setTickets] = useState<TaskTicket[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const updateTicket = (index: number, patch: Partial<TaskTicket>) => {
    setTickets((current) =>
      updateAt(current, index, { ...current[index], ...patch }),
    );
  };

  const handleGenerate = async () => {
    if (!selectedId) {
      setError('元になる回答を選択してください');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/workspace/tasks/breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: selectedId }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, 'タスク案を生成できませんでした'));
        return;
      }
      const rawTickets =
        typeof payload === 'object' && payload !== null
          ? (payload as { tickets?: unknown }).tickets
          : null;
      const parsed = TaskBreakdownSchema.safeParse({ tickets: rawTickets });
      if (!parsed.success) {
        setError('タスク案の形式が正しくありません');
        return;
      }
      setTickets(parsed.data.tickets);
      setNotice('タスク案を生成しました。必要に応じて編集してください。');
    } catch {
      setError('タスク案を生成できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const validate = (): boolean => {
    const parsed = TaskBreakdownSchema.safeParse({ tickets });
    if (!parsed.success) {
      setError('タイトル・目的・作業・完了条件・見積を確認してください');
      return false;
    }
    setError(null);
    return true;
  };

  const handleCopyMarkdown = async () => {
    if (!validate()) return;
    const ok = await copyText(ticketsToMarkdown(tickets));
    if (!ok) {
      setError('Markdown をコピーできませんでした');
      return;
    }
    setNotice('Markdown をコピーしました');
  };

  const handleCopyJson = async () => {
    if (!validate()) return;
    const ok = await copyText(JSON.stringify({ tickets }, null, 2));
    if (!ok) {
      setError('JSON をコピーできませんでした');
      return;
    }
    setNotice('JSON をコピーしました');
  };

  const handleDownloadCsv = () => {
    if (!validate()) return;
    const blob = new Blob([ticketsToCsv(tickets)], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tasks.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    if (!validate()) return;
    const blob = new Blob([ticketsToMarkdown(tickets)], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tasks.md';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[260px] flex-1 text-[10px] font-medium text-ink-2">
            元になる回答
            <select
              value={selectedId}
              onChange={(event) => setSelectedId(event.target.value)}
              disabled={sources.length === 0 || busy}
              className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none disabled:cursor-not-allowed disabled:text-faint"
            >
              {sources.length === 0 ? (
                <option value="">回答がありません</option>
              ) : (
                sources.map((source, index) => (
                  <option key={source.id} value={source.id}>
                    回答 {index + 1} · {source.expertId ?? 'AI'} ·{' '}
                    {DATE_FORMATTER.format(new Date(source.createdAt))}
                  </option>
                ))
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={busy || !selectedId}
            className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
          >
            {busy ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Wand2 size={12} aria-hidden="true" />
            )}
            {busy ? '生成中…' : 'タスクに分解'}
          </button>
        </div>
        <p className="mt-2 text-[9px] text-muted">
          JSON で生成し、zod 検証に失敗した場合は 1 回だけ再生成します。元の回答本文は CSV に含めません。
        </p>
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

      {tickets.length === 0 ? (
        <section className="mt-4 rounded-card border border-dashed border-line-2 bg-surface px-5 py-10 text-center">
          <Wand2 size={24} className="mx-auto text-faint" aria-hidden="true" />
          <p className="mt-3 text-[12.5px] font-medium text-ink-2">
            まだタスク案がありません
          </p>
          <p className="mt-1 text-[10px] text-muted">
            回答を選んで「タスクに分解」を押してください。
          </p>
        </section>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[10px] text-muted">
              {tickets.length} 件のチケット
            </span>
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="ml-auto rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              Markdown をコピー
            </button>
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              JSON をコピー
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              <Download size={11} aria-hidden="true" />
              Markdown
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              <Download size={11} aria-hidden="true" />
              CSV
            </button>
          </div>
          <div className="mt-2 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[1180px] border-collapse text-left">
              <caption className="sr-only">生成されたタスク案</caption>
              <thead>
                <tr className="border-b border-line bg-surface-2 text-[9px] text-muted">
                  <th className="px-2 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">タイトル</th>
                  <th className="px-2 py-2 font-medium">目的</th>
                  <th className="px-2 py-2 font-medium">作業（1行1件）</th>
                  <th className="px-2 py-2 font-medium">完了条件（1行1件）</th>
                  <th className="px-2 py-2 font-medium">優先度</th>
                  <th className="px-2 py-2 font-medium">見積(h)</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket, index) => (
                  <tr key={index} className="border-b border-line last:border-b-0">
                    <td className="px-2 py-2 font-mono text-[9px] text-muted">
                      {index + 1}
                    </td>
                    <td className="px-2 py-2 align-top">
                      <input
                        value={ticket.title}
                        maxLength={40}
                        onChange={(event) =>
                          updateTicket(index, { title: event.target.value })
                        }
                        className="w-40 rounded-button border border-line bg-surface px-1.5 py-1 text-[10px] text-ink focus:border-blue focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <textarea
                        value={ticket.purpose}
                        rows={2}
                        onChange={(event) =>
                          updateTicket(index, { purpose: event.target.value })
                        }
                        className="w-48 resize-y rounded-button border border-line bg-surface px-1.5 py-1 text-[10px] text-ink focus:border-blue focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <textarea
                        value={ticket.tasks.join('\n')}
                        rows={3}
                        onChange={(event) =>
                          updateTicket(index, {
                            tasks: event.target.value.split('\n'),
                          })
                        }
                        className="w-48 resize-y rounded-button border border-line bg-surface px-1.5 py-1 font-mono text-[9px] text-ink focus:border-blue focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <textarea
                        value={ticket.done_when.join('\n')}
                        rows={3}
                        onChange={(event) =>
                          updateTicket(index, {
                            done_when: event.target.value.split('\n'),
                          })
                        }
                        className="w-48 resize-y rounded-button border border-line bg-surface px-1.5 py-1 font-mono text-[9px] text-ink focus:border-blue focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <select
                        value={ticket.priority}
                        onChange={(event) =>
                          updateTicket(index, {
                            priority: event.target
                              .value as TaskTicket['priority'],
                          })
                        }
                        className="rounded-button border border-line bg-surface px-1.5 py-1 text-[10px] text-ink focus:border-blue focus:outline-none"
                      >
                        {(['high', 'medium', 'low'] as const).map((priority) => (
                          <option key={priority} value={priority}>
                            {PRIORITY_LABEL[priority]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 align-top">
                      <input
                        type="number"
                        min={2}
                        max={8}
                        step={0.5}
                        value={ticket.estimate_hours}
                        onChange={(event) =>
                          updateTicket(index, {
                            estimate_hours: Number(event.target.value),
                          })
                        }
                        className="w-16 rounded-button border border-line bg-surface px-1.5 py-1 text-[10px] text-ink focus:border-blue focus:outline-none"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
