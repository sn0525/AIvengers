import {
  mockAnswer,
  mockDecisions,
  type WorkspaceCitation,
  type WorkspaceDecision,
} from "@/lib/workspace/mock";
import { cn } from "@/lib/utils/cn";

const DECISION_STATUS_CLASS: Record<WorkspaceDecision["status"], string> = {
  提案: "bg-amber-soft text-amber",
  合意: "bg-teal-soft text-teal",
  却下: "bg-rose-soft text-rose",
};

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

export function ContextPanel() {
  const { citations, coverage } = mockAnswer;

  return (
    <aside
      aria-label="根拠と決定事項"
      className="flex w-[356px] shrink-0 flex-col border-l border-line bg-surface"
    >
      <div
        role="group"
        aria-label="右パネルの表示"
        className="flex shrink-0 items-center gap-1 border-b border-line px-3 py-2.5"
      >
        <span
          aria-current="true"
          className="inline-flex items-center gap-1 rounded-button bg-blue-soft px-2.5 py-1 text-[10px] font-medium text-blue-ink"
        >
          根拠
          <span className="font-mono text-[9px]">{citations.length}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-button px-2.5 py-1 text-[10px] text-muted">
          成果物
          <span className="font-mono text-[9px] text-faint">1</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-button px-2.5 py-1 text-[10px] text-muted">
          決定
          <span className="font-mono text-[9px] text-faint">
            {mockDecisions.length}
          </span>
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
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
              最新 {mockDecisions.length} 件
            </span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {mockDecisions.map((decision) => (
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
                    {decision.status}
                  </span>
                  <span className="ml-auto text-[9px] text-muted">
                    {decision.decidedAt}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-[1.7] text-ink-2">
                  {decision.body}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
