'use client';

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { WorkspaceCitation } from "@/lib/workspace/rag-types";
import type {
  WorkspaceContext,
  WorkspaceContextDecision,
} from "@/lib/workspace/repository";
import { cn } from "@/lib/utils/cn";
import { nextTabIndex } from "@/lib/utils/tabs";
import { useWorkspaceAnswer } from "./WorkspaceAnswerProvider";

type ContextTab = "evidence" | "artifacts" | "decisions";
const CONTEXT_TABS: ContextTab[] = ["evidence", "artifacts", "decisions"];

const DECISION_STATUS_CLASS: Record<
  WorkspaceContextDecision["status"],
  string
> = {
  proposed: "bg-amber-soft text-amber",
  agreed: "bg-teal-soft text-teal",
  rejected: "bg-rose-soft text-rose",
};

const DECISION_STATUS_LABEL: Record<
  WorkspaceContextDecision["status"],
  string
> = {
  proposed: "提案",
  agreed: "合意",
  rejected: "却下",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric",
  day: "numeric",
  timeZone: "Asia/Tokyo",
});

function formatDate(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

function SourceCard({
  citation,
  active,
  onSelect,
}: {
  citation: WorkspaceCitation;
  active: boolean;
  onSelect: (marker: number) => void;
}) {
  return (
    <article
      id={`citation-card-${citation.marker}`}
      role="button"
      tabIndex={0}
      aria-label={`引用 ${citation.marker} を回答内に表示`}
      aria-current={active ? "true" : undefined}
      onClick={() => onSelect(citation.marker)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(citation.marker);
        }
      }}
      className={cn(
        "cursor-pointer rounded-panel border bg-surface-2 p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/40",
        active ? "border-blue ring-2 ring-blue/20" : "border-line hover:border-blue/60",
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-chip bg-blue font-mono text-[9px] font-bold text-surface">
          {citation.marker}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-medium text-ink-2">
            {citation.documentTitle}
          </p>
          <p className="mt-0.5 text-[10px] text-muted">
            {citation.heading || "本文"}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[9px] text-teal">
          RRF {citation.score.toFixed(3)}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap border-l-2 border-line-2 pl-2 text-[11px] leading-[1.8] text-ink-2">
        {citation.quote || "原文を表示できません"}
      </p>
      <p className="mt-2 text-right text-[9px] text-blue-ink">
        回答内の [{citation.marker}] を表示 →
      </p>
    </article>
  );
}

export function ContextPanel({
  context,
}: {
  context: WorkspaceContext | null;
}) {
  const { answer, activeMarker, selectCitation } = useWorkspaceAnswer();
  const citations = answer?.citations ?? [];
  const coverage = answer?.coverage ?? null;
  const [tab, setTab] = useState<ContextTab>('evidence');
  const tabRefs = useRef<Record<ContextTab, HTMLButtonElement | null>>({
    evidence: null,
    artifacts: null,
    decisions: null,
  });
  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const next = nextTabIndex(event.key, index, CONTEXT_TABS.length);
    if (next === null) return;
    event.preventDefault();
    const nextTab = CONTEXT_TABS[next];
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  useEffect(() => {
    if (activeMarker === null) return;
    const element = document.getElementById(
      `citation-card-${activeMarker}`,
    );
    element?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeMarker, answer]);

  const focusCitation = (marker: number) => {
    selectCitation(marker);
    requestAnimationFrame(() => {
      document
        .getElementById(`citation-chip-${marker}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  if (!context) {
    return (
      <aside
        aria-label="根拠と決定事項"
        className="flex min-h-0 w-full flex-1 flex-col border-l border-line bg-surface"
      >
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-[11px] font-medium text-ink-2">
            表示できる文脈がありません
          </p>
          <p className="mt-1 text-[10px] leading-[1.7] text-muted">
            プロジェクトを作成すると、根拠と決定事項がここに表示されます。
          </p>
        </div>
      </aside>
    );
  }

  const decisions = context.decisions;

  return (
    <aside
      aria-label="根拠と決定事項"
      className="flex min-h-0 w-full flex-1 flex-col border-l border-line bg-surface"
    >
      <div
        role="tablist"
        aria-label="右パネルの表示"
        className="flex shrink-0 items-center gap-1 border-b border-line px-3 py-2.5"
      >
        <button
          ref={(element) => {
            tabRefs.current.evidence = element;
          }}
          type="button"
          role="tab"
          id="context-tab-evidence"
          aria-selected={tab === "evidence"}
          aria-controls="context-evidence-panel"
          tabIndex={tab === "evidence" ? 0 : -1}
          onClick={() => setTab("evidence")}
          onKeyDown={(event) => handleTabKeyDown(event, 0)}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-button px-2.5 py-1 text-[10px] font-medium",
            tab === "evidence"
              ? "bg-blue-soft text-blue-ink"
              : "text-muted hover:bg-surface-2",
          )}
        >
          根拠
          <span className="font-mono text-[9px]">{citations.length}</span>
        </button>
        <button
          ref={(element) => {
            tabRefs.current.artifacts = element;
          }}
          type="button"
          role="tab"
          id="context-tab-artifacts"
          aria-selected={tab === "artifacts"}
          aria-controls="context-artifacts-panel"
          tabIndex={tab === "artifacts" ? 0 : -1}
          onClick={() => setTab("artifacts")}
          onKeyDown={(event) => handleTabKeyDown(event, 1)}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-button px-2.5 py-1 text-[10px] font-medium",
            tab === "artifacts"
              ? "bg-blue-soft text-blue-ink"
              : "text-muted hover:bg-surface-2",
          )}
        >
          成果物
        </button>
        <button
          ref={(element) => {
            tabRefs.current.decisions = element;
          }}
          type="button"
          role="tab"
          id="context-tab-decisions"
          aria-selected={tab === "decisions"}
          aria-controls="context-decisions-panel"
          tabIndex={tab === "decisions" ? 0 : -1}
          onClick={() => setTab("decisions")}
          onKeyDown={(event) => handleTabKeyDown(event, 2)}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-button px-2.5 py-1 text-[10px] font-medium",
            tab === "decisions"
              ? "bg-blue-soft text-blue-ink"
              : "text-muted hover:bg-surface-2",
          )}
        >
          決定
          <span className="font-mono text-[9px] text-faint">
            {decisions.length}
          </span>
        </button>
      </div>

      <div
        role="tabpanel"
        id="context-evidence-panel"
        aria-labelledby="context-tab-evidence"
        tabIndex={0}
        hidden={tab !== "evidence"}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-ink">引用</h2>
          <span className="text-[9px] text-muted">回答内の [n] に対応</span>
        </div>

        <div className="mb-3 rounded-panel border border-line bg-surface-2 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-medium text-ink-2">
              引用 {citations.length} 件
            </p>
            <span className="text-[9px] text-muted">
              {answer?.searchMode === "hybrid"
                ? "ハイブリッド検索"
                : answer?.searchMode === "lexical"
                  ? "語彙検索のみ"
                  : "RAG なし"}
            </span>
          </div>
          {citations.length > 0 ? (
            <>
              <p className="mt-1 text-[10px] text-muted">
                カバレッジ{" "}
                {Math.round((coverage?.ratio ?? 0) * 100)}%（
                {coverage?.citedClaims ?? 0} /{" "}
                {coverage?.sentenceCount ?? 0} 文）
              </p>
              {coverage && coverage.ratio < 0.5 ? (
                <p className="mt-1 text-[10px] font-medium text-amber">
                  根拠が不足しています
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-1 text-[10px] text-muted">
              {answer
                ? "この回答には引用がありません（根拠なし）"
                : "回答を送信すると、根拠がここに表示されます"}
            </p>
          )}
        </div>

        {citations.length > 0 ? (
          <ul className="space-y-2">
            {citations.map((citation) => (
              <li key={citation.id}>
                <SourceCard
                  citation={citation}
                  active={activeMarker === citation.marker}
                  onSelect={focusCitation}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-panel border border-dashed border-line-2 bg-surface-2 px-3 py-4 text-[10px] leading-[1.8] text-muted">
            引用チップが付いた回答は、ここに原文を表示します。
          </p>
        )}

      </div>

      <div
        role="tabpanel"
        id="context-artifacts-panel"
        aria-labelledby="context-tab-artifacts"
        tabIndex={0}
        hidden={tab !== "artifacts"}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        <h2 className="text-[11px] font-bold text-ink">成果物</h2>
        <p className="mt-2 text-[10px] leading-[1.8] text-muted">
          回答カードの「成果物に保存」から作成した要件定義・設計メモ・議事録を、成果物画面で編集できます。
        </p>
        <Link
          href="/artifacts"
          className="mt-3 flex items-center justify-between rounded-button border border-line bg-surface px-3 py-2 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
        >
          成果物・決定事項を開く
          <span aria-hidden="true">→</span>
        </Link>
        <Link
          href="/artifacts?tab=decisions"
          className="mt-2 flex items-center justify-between rounded-button border border-line bg-surface px-3 py-2 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
        >
          決定事項の一覧を開く
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div
        role="tabpanel"
        id="context-decisions-panel"
        aria-labelledby="context-tab-decisions"
        tabIndex={0}
        hidden={tab !== "decisions"}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-ink">決定事項</h2>
          <span className="text-[9px] text-muted">
            最新 {Math.min(decisions.length, 5)} 件
          </span>
        </div>
        {decisions.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {decisions.slice(0, 5).map((decision) => (
              <li
                key={decision.id}
                className="rounded-panel border border-line bg-surface px-2.5 py-2"
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[9px] text-muted">
                    {decision.code}
                  </span>
                  <span
                    className={cn(
                      "rounded-chip px-1.5 py-0.5 text-[9px] font-medium",
                      DECISION_STATUS_CLASS[decision.status],
                    )}
                  >
                    {DECISION_STATUS_LABEL[decision.status]}
                  </span>
                  <span className="ml-auto text-[9px] text-muted">
                    {formatDate(decision.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-[1.7] text-ink-2">
                  {decision.body}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-panel border border-line bg-surface-2 px-2.5 py-2 text-[10px] text-muted">
            決定事項はまだありません。回答カードの「決定にする」から追加できます。
          </p>
        )}
        <Link
          href="/artifacts?tab=decisions"
          className="mt-3 flex items-center justify-between rounded-button border border-line bg-surface px-3 py-2 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
        >
          すべての決定事項を開く
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </aside>
  );
}
