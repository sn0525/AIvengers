import {
  mockAnswer,
  type WorkspaceCitation,
} from "@/lib/workspace/mock";
import type {
  WorkspaceContext,
  WorkspaceContextDecision,
} from "@/lib/workspace/repository";
import { cn } from "@/lib/utils/cn";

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

function HighlightedExcerpt({
  text,
  highlight,
}: {
  text: string;
  highlight: string;
}) {
  const index = text.indexOf(highlight);
  if (index < 0) {
    return <>{text}</>;
  }
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-chip bg-amber-soft px-0.5 text-ink">
        {highlight}
      </mark>
      {text.slice(index + highlight.length)}
    </>
  );
}

function SourceCard({ citation }: { citation: WorkspaceCitation }) {
  return (
    <article className="rounded-panel border border-line bg-surface-2 p-3">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-chip bg-blue font-mono text-[9px] font-bold text-surface">
          {citation.marker}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-medium text-ink-2">
            {citation.documentTitle}
          </p>
          <p className="mt-0.5 text-[10px] text-muted">
            {citation.heading}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[9px] text-teal">
          {Math.round(citation.score * 100)}%
        </span>
      </div>
      <p className="mt-2 border-l-2 border-line-2 pl-2 text-[11px] leading-[1.8] text-ink-2">
        <HighlightedExcerpt
          text={citation.excerpt}
          highlight={citation.highlight}
        />
      </p>
    </article>
  );
}

export function ContextPanel({ context }: { context: WorkspaceContext | null }) {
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

  const { citations, coverage } = mockAnswer;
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
          type="button"
          role="tab"
          id="context-tab-evidence"
          aria-selected={true}
          aria-controls="context-evidence-panel"
          className="inline-flex items-center gap-1 rounded-button bg-blue-soft px-2.5 py-1 text-[10px] font-medium text-blue-ink"
        >
          根拠
          <span className="font-mono text-[9px]">{citations.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={false}
          aria-disabled="true"
          title="成果物タブは P6' で実装予定です"
          className="inline-flex cursor-not-allowed items-center gap-1 rounded-button px-2.5 py-1 text-[10px] text-muted"
        >
          成果物
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={false}
          aria-disabled="true"
          title="決定タブは P6' で実装予定です"
          className="inline-flex cursor-not-allowed items-center gap-1 rounded-button px-2.5 py-1 text-[10px] text-muted"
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
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-ink">引用</h2>
          <span className="text-[9px] text-muted">回答内の [n] に対応</span>
        </div>
        <ul className="space-y-2">
          {citations.map((citation) => (
            <li key={citation.id}>
              <SourceCard citation={citation} />
            </li>
          ))}
        </ul>

        <section
          aria-labelledby="coverage-heading"
          className="mt-4 rounded-panel border border-line bg-surface-2 p-3"
        >
          <div className="flex items-center justify-between">
            <h2
              id="coverage-heading"
              className="text-[10px] font-bold text-ink"
            >
              引用カバレッジ
            </h2>
            <span className="text-[9px] text-muted">
              引用 {coverage.citedClaims} · 未引用 {coverage.uncitedClaims}
            </span>
          </div>
          <p className="mt-1 flex items-end gap-1">
            <span
              className={cn(
                "font-mono text-[19px] font-bold leading-none",
                coverage.ratio >= 60 ? "text-teal" : "text-amber",
              )}
            >
              {coverage.ratio}%
            </span>
            <span className="text-[9px] text-muted">の主張に引用あり</span>
          </p>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label="引用カバレッジ"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={coverage.ratio}
          >
            <div
              className="h-full rounded-full bg-teal"
              style={{ width: `${coverage.ratio}%` }}
            />
          </div>
        </section>

        <section aria-labelledby="decisions-heading" className="mt-5">
          <div className="flex items-center justify-between">
            <h2
              id="decisions-heading"
              className="text-[11px] font-bold text-ink"
            >
              決定事項
            </h2>
            <span className="text-[9px] text-muted">
              最新 {decisions.length} 件
            </span>
          </div>
          {decisions.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {decisions.map((decision) => (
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
            <p className="mt-2 rounded-panel border border-line bg-surface-2 px-2.5 py-2 text-[10px] text-muted">
              決定事項はまだありません
            </p>
          )}
        </section>
      </div>
    </aside>
  );
}
