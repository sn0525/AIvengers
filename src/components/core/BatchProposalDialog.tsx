'use client';

import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import type {
  DevelopmentTheme,
  DevelopmentThemeExpert,
} from '@/lib/workspace/theme-types';

const ORDER: readonly DevelopmentThemeExpert[] = [
  'pm',
  'se',
  'uiux',
  'db',
  'qa',
];

const LABEL: Record<DevelopmentThemeExpert, string> = {
  pm: 'PM AI',
  se: 'SE AI',
  uiux: 'UI/UX AI',
  db: 'DB AI',
  qa: 'QA AI',
};

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

export function BatchProposalDialog({
  projectId,
  proposals,
  onClose,
  onUpdated,
}: {
  projectId: string;
  proposals: DevelopmentTheme[];
  onClose: () => void;
  onUpdated: (themes: DevelopmentTheme[]) => void;
}) {
  const ordered = [...proposals].sort(
    (a, b) => ORDER.indexOf(a.expertKey) - ORDER.indexOf(b.expertKey),
  );
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const proposal of proposals) {
      initial[proposal.expertKey] =
        proposal.recommendedOption ??
        proposal.decisionOptions[0] ??
        'おまかせで進める';
    }
    return initial;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useFocusTrap({
    open: true,
    onClose: () => {
      if (!busy) onClose();
    },
  });

  const submit = async () => {
    if (busy) return;
    const payloadAnswers = ordered
      .map((proposal) => ({
        expertKey: proposal.expertKey,
        answer: answers[proposal.expertKey]?.trim() ?? '',
      }))
      .filter((answer) => answer.answer.length > 0);
    if (payloadAnswers.length === 0) {
      setError('回答を入力してください');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/proposals/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          answers: payloadAnswers,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? '提案の回答を保存できませんでした');
        return;
      }
      const themes =
        typeof payload === 'object' && payload !== null
          ? (payload as { themes?: unknown }).themes
          : null;
      if (!Array.isArray(themes)) {
        setError('提案の回答を保存できませんでした');
        return;
      }
      onUpdated(themes as DevelopmentTheme[]);
    } catch {
      setError('提案の回答を保存できませんでした');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4 py-6"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-proposal-title"
        tabIndex={-1}
        className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-card border border-line bg-surface shadow-pop"
      >
        <header className="flex items-start gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2
              id="batch-proposal-title"
              className="text-[14px] font-bold text-ink"
            >
              {ordered.length}人の提案をまとめて確認
            </h2>
            <p className="mt-0.5 text-[10px] leading-[1.7] text-muted">
              候補を初期選択しています。変更して、まとめて確定できます。
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!busy) onClose();
            }}
            aria-label="閉じる"
            disabled={busy}
            className="inline-flex size-7 items-center justify-center rounded-button text-muted hover:bg-surface-2 hover:text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <div className="space-y-3">
            {ordered.map((proposal) => {
              const answer =
                answers[proposal.expertKey] ??
                proposal.recommendedOption ??
                proposal.decisionOptions[0] ??
                'おまかせで進める';
              const options = proposal.decisionOptions;
              return (
                <section
                  key={proposal.expertKey}
                  className="rounded-panel border border-line bg-surface-2 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[10px] font-semibold text-blue-ink">
                      {LABEL[proposal.expertKey]}
                    </span>
                    <span className="text-[10px] font-medium text-muted">
                      {proposal.theme}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-[1.7] text-ink">
                    <span className="font-semibold text-amber">まずは: </span>
                    {proposal.decision}
                  </p>

                  {options.length > 0 ? (
                    <fieldset className="mt-2">
                      <legend className="sr-only">
                        {LABEL[proposal.expertKey]} への回答
                      </legend>
                      <div className="flex flex-wrap gap-1.5">
                        {options.map((option) => {
                          const selected = answer === option;
                          return (
                            <label
                              key={option}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-chip border px-2 py-1 text-[10px] font-medium ${
                                selected
                                  ? 'border-blue bg-blue-soft text-blue-ink'
                                  : 'border-line bg-surface text-ink-2 hover:border-blue/50'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`batch-${proposal.expertKey}`}
                                value={option}
                                checked={selected}
                                onChange={() =>
                                  setAnswers((previous) => ({
                                    ...previous,
                                    [proposal.expertKey]: option,
                                  }))
                                }
                                className="sr-only"
                              />
                              {selected ? (
                                <Check size={10} aria-hidden="true" />
                              ) : null}
                              {option}
                              {option === proposal.recommendedOption ? (
                                <span className="text-[8px] text-blue-ink/70">
                                  おすすめ
                                </span>
                              ) : null}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ) : (
                    <label className="mt-2 block text-[10px] text-muted">
                      回答
                      <input
                        type="text"
                        value={answer}
                        onChange={(event) =>
                          setAnswers((previous) => ({
                            ...previous,
                            [proposal.expertKey]: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-button border border-line bg-surface px-2.5 py-1.5 text-[11px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
                        placeholder="おまかせで進める"
                      />
                    </label>
                  )}

                  {proposal.nextDecision ? (
                    <p className="mt-2 text-[10px] leading-[1.6] text-muted">
                      <span className="font-semibold text-blue-ink">次は: </span>
                      {proposal.nextDecision}
                    </p>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>

        <footer className="border-t border-line px-4 py-3">
          {error ? (
            <p
              role="alert"
              className="mb-2 rounded-panel bg-rose-soft px-3 py-2 text-[10px] text-rose"
            >
              {error}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <p className="mr-auto text-[9px] leading-[1.6] text-muted">
              回答は決定事項として保存され、すべてのAIが参照します。
            </p>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[11px] font-semibold text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={13} aria-hidden="true" />
              )}
              {busy ? '保存中…' : 'まとめて確定'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
