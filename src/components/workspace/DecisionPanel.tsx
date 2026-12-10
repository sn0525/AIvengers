'use client';

import { useRef, useState } from 'react';
import { Loader2, Pencil, Plus } from 'lucide-react';
import type { WorkspaceDecisionRecord } from '@/lib/workspace/decisions-repository';
import {
  nextDecisionCode,
  type WorkspaceDecisionStatus,
} from '@/lib/workspace/decisions';

const STATUS_LABEL: Record<WorkspaceDecisionStatus, string> = {
  proposed: '提案',
  agreed: '合意',
  rejected: '却下',
};

const STATUS_CLASS: Record<WorkspaceDecisionStatus, string> = {
  proposed: 'bg-amber-soft text-amber',
  agreed: 'bg-teal-soft text-teal',
  rejected: 'bg-rose-soft text-rose',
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

export function DecisionPanel({
  initialDecisions,
  initialNextCode,
}: {
  initialDecisions: WorkspaceDecisionRecord[];
  initialNextCode: string;
}) {
  const [decisions, setDecisions] = useState(initialDecisions);
  const [nextCode, setNextCode] = useState(initialNextCode);
  const [body, setBody] = useState('');
  const [rationale, setRationale] = useState('');
  const [status, setStatus] = useState<WorkspaceDecisionStatus>('proposed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editRationale, setEditRationale] = useState('');
  const editRef = useRef<HTMLTextAreaElement>(null);

  const handleCreate = async () => {
    if (!body.trim()) {
      setError('本文を入力してください');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/workspace/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body: body.trim(),
          rationale: rationale.trim(),
          status,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '決定事項を保存できませんでした'));
        return;
      }
      const decision =
        typeof payload === 'object' && payload !== null
          ? (payload as { decision?: WorkspaceDecisionRecord }).decision
          : undefined;
      if (!decision) {
        setError('決定事項の応答を読み取れませんでした');
        return;
      }
      setDecisions((current) => [decision, ...current]);
      setNextCode(
        nextDecisionCode([
          ...decisions.map((item) => item.code),
          decision.code,
        ]),
      );
      setBody('');
      setRationale('');
      setStatus('proposed');
      setNotice(`${decision.code} を追加しました`);
    } catch {
      setError('決定事項を保存できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    decision: WorkspaceDecisionRecord,
    nextStatus: WorkspaceDecisionStatus,
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/workspace/decisions/${decision.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '状態を変更できませんでした'));
        return;
      }
      const updated =
        typeof payload === 'object' && payload !== null
          ? (payload as { decision?: WorkspaceDecisionRecord }).decision
          : undefined;
      if (!updated) {
        setError('決定事項の応答を読み取れませんでした');
        return;
      }
      setDecisions((current) =>
        current.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      );
      setNotice(
        `${updated.code} を「${STATUS_LABEL[updated.status]}」に変更しました`,
      );
    } catch {
      setError('状態を変更できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const startEditing = (decision: WorkspaceDecisionRecord) => {
    setEditingId(decision.id);
    setEditBody(decision.body);
    setEditRationale(decision.rationale);
    setError(null);
    setNotice(null);
    requestAnimationFrame(() => editRef.current?.focus());
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditBody('');
    setEditRationale('');
  };

  const handleUpdate = async (decision: WorkspaceDecisionRecord) => {
    if (!editBody.trim()) {
      setError('本文を入力してください');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/workspace/decisions/${decision.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: editBody.trim(),
            rationale: editRationale.trim(),
          }),
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readErrorMessage(payload, '決定事項を更新できませんでした'));
        return;
      }
      const updated =
        typeof payload === 'object' && payload !== null
          ? (payload as { decision?: WorkspaceDecisionRecord }).decision
          : undefined;
      if (!updated) {
        setError('決定事項の応答を読み取れませんでした');
        return;
      }
      setDecisions((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setNotice(`${updated.code} を更新しました`);
      cancelEditing();
    } catch {
      setError('決定事項を更新できませんでした');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div aria-busy={busy}>
      {error ? (
        <div
          role="alert"
          className="mb-3 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2 text-[11px] text-rose"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mb-3 rounded-panel border border-teal/30 bg-teal-soft px-3 py-2 text-[11px] text-teal"
        >
          {notice}
        </p>
      ) : null}

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[12px] font-bold text-ink">決定を追加</h2>
          <span className="rounded-chip bg-blue-soft px-2 py-0.5 font-mono text-[9px] text-blue-ink">
            次のコード {nextCode}
          </span>
        </div>
        <label className="mt-3 block text-[10px] font-medium text-ink-2">
          本文
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={3}
            className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] text-ink focus:border-blue focus:outline-none"
            placeholder="何を決めたか"
          />
        </label>
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_180px]">
          <label className="block text-[10px] font-medium text-ink-2">
            理由
            <textarea
              value={rationale}
              onChange={(event) => setRationale(event.target.value)}
              rows={2}
              className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] text-ink focus:border-blue focus:outline-none"
              placeholder="判断の理由（任意）"
            />
          </label>
          <label className="block text-[10px] font-medium text-ink-2">
            状態
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as WorkspaceDecisionStatus)
              }
              className="mt-1 block w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink focus:border-blue focus:outline-none"
            >
              {(['proposed', 'agreed', 'rejected'] as const).map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={busy || !body.trim()}
            className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
          >
            {busy ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Plus size={12} aria-hidden="true" />
            )}
            追加
          </button>
        </div>
      </section>

      {decisions.length === 0 ? (
        <section className="mt-4 rounded-card border border-dashed border-line-2 bg-surface px-5 py-10 text-center">
          <p className="text-[12.5px] font-medium text-ink-2">
            決定事項はまだありません
          </p>
          <p className="mt-1 text-[10px] text-muted">
            上のフォーム、または回答カードの「決定にする」から追加できます。
          </p>
        </section>
      ) : (
        <ul className="mt-4 space-y-2">
          {decisions.map((decision) => (
            <li
              key={decision.id}
              className="rounded-card border border-line bg-surface p-3 shadow-card"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold text-ink-2">
                  {decision.code}
                </span>
                <span
                  className={`rounded-chip px-1.5 py-0.5 text-[9px] font-medium ${STATUS_CLASS[decision.status]}`}
                >
                  {STATUS_LABEL[decision.status]}
                </span>
                <span className="ml-auto font-mono text-[9px] text-muted">
                  {formatDate(decision.createdAt)}
                </span>
                <select
                  value={decision.status}
                  onChange={(event) =>
                    void handleStatusChange(
                      decision,
                      event.target.value as WorkspaceDecisionStatus,
                    )
                  }
                  disabled={busy}
                  aria-label={`${decision.code} の状態`}
                  className="rounded-button border border-line bg-surface px-1.5 py-1 text-[9px] text-ink focus:border-blue focus:outline-none disabled:cursor-not-allowed disabled:text-faint"
                >
                  {(['proposed', 'agreed', 'rejected'] as const).map(
                    (value) => (
                      <option key={value} value={value}>
                        {STATUS_LABEL[value]}
                      </option>
                    ),
                  )}
                </select>
                {editingId !== decision.id ? (
                  <button
                    type="button"
                    onClick={() => startEditing(decision)}
                    disabled={busy}
                    aria-label={`${decision.code} の本文を編集`}
                    className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2 py-1 text-[9px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
                  >
                    <Pencil size={10} aria-hidden="true" />
                    編集
                  </button>
                ) : null}
              </div>
              {editingId === decision.id ? (
                <div className="mt-2 space-y-2">
                  <label className="block text-[10px] font-medium text-ink-2">
                    本文
                    <textarea
                      ref={editRef}
                      value={editBody}
                      onChange={(event) => setEditBody(event.target.value)}
                      rows={4}
                      disabled={busy}
                      className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] leading-[1.8] text-ink focus:border-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40 disabled:cursor-not-allowed"
                    />
                  </label>
                  <label className="block text-[10px] font-medium text-ink-2">
                    理由
                    <textarea
                      value={editRationale}
                      onChange={(event) => setEditRationale(event.target.value)}
                      rows={2}
                      disabled={busy}
                      className="mt-1 block w-full resize-y rounded-button border border-line bg-surface px-2.5 py-2 text-[12px] text-ink focus:border-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40 disabled:cursor-not-allowed"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={busy}
                      className="rounded-button border border-line bg-surface px-3 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
                    >
                      キャンセル
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdate(decision)}
                      disabled={busy || !editBody.trim()}
                      aria-busy={busy}
                      className="inline-flex items-center gap-1 rounded-button bg-blue px-3 py-1 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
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
                <>
                  <p
                    className="mt-2 line-clamp-6 whitespace-pre-wrap text-[12px] leading-[1.8] text-ink-2"
                    title={decision.body}
                  >
                    {decision.body}
                  </p>
                  {decision.rationale ? (
                    <p className="mt-1 text-[10px] leading-[1.7] text-muted">
                      理由: {decision.rationale}
                    </p>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
