import { Cpu, Sparkles } from "lucide-react";
import { mockConversation, mockModel } from "@/lib/workspace/mock";
import { cn } from "@/lib/utils/cn";

const VIEWS = ["対話", "議論", "成果物", "根拠"] as const;

export function TopBar() {
  return (
    <header className="flex h-16 shrink-0 items-center gap-5 border-b border-line bg-surface px-5">
      <div className="flex shrink-0 items-center gap-2.5">
        <span
          className="flex size-8 items-center justify-center rounded-button bg-blue text-surface"
          aria-hidden="true"
        >
          <Sparkles size={16} strokeWidth={2} />
        </span>
        <span className="text-[15px] font-bold tracking-tight text-ink">
          AIvengers
        </span>
      </div>

      <nav aria-label="パンくず" className="min-w-0">
        <ol className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted">
          <li>卒業研究</li>
          <li aria-hidden="true" className="text-faint">
            /
          </li>
          <li>AIvengers</li>
          <li aria-hidden="true" className="text-faint">
            /
          </li>
          <li className="truncate font-medium text-ink-2">
            {mockConversation.title}
          </li>
        </ol>
      </nav>

      <div
        role="group"
        aria-label="ビュー切替"
        className="ml-auto hidden shrink-0 items-center gap-0.5 rounded-panel border border-line bg-surface-2 p-0.5 lg:flex"
      >
        {VIEWS.map((view) => (
          <span
            key={view}
            aria-current={view === "対話" ? "page" : undefined}
            className={cn(
              "rounded-button px-2.5 py-1 text-[10px] font-medium",
              view === "対話"
                ? "bg-surface text-blue-ink shadow-card"
                : "text-muted",
            )}
          >
            {view}
          </span>
        ))}
      </div>

      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-chip border border-line bg-surface px-2 py-1 font-mono text-[9px] text-ink-2"
        lang="en"
      >
        <Cpu size={11} aria-hidden="true" />
        {mockModel}
      </span>

      <span
        role="img"
        aria-label="研究アカウント"
        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-violet-soft text-[11px] font-bold text-violet"
      >
        研
      </span>
    </header>
  );
}
