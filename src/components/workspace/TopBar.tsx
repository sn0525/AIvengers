import Link from "next/link";
import { Cpu, Sparkles } from "lucide-react";
import type { WorkspaceContext } from "@/lib/workspace/repository";
import { mockModel } from "@/lib/workspace/mock";
import { cn } from "@/lib/utils/cn";
import { DrawerToggles } from "./DrawerToggles";

const VIEWS = [
  { id: "chat", label: "対話", href: "/" },
  { id: "discussion", label: "議論", href: null },
  { id: "artifacts", label: "成果物", href: "/artifacts" },
  { id: "library", label: "資料", href: "/library" },
] as const;

export function TopBar({
  context,
  conversationTitle,
}: {
  context: WorkspaceContext | null;
  conversationTitle: string;
}) {
  const projectName = context?.project.name ?? "プロジェクトなし";
  const crumbTitle =
    conversationTitle === "新しい会話" ? "ワークスペース" : conversationTitle;

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:gap-4 sm:px-5">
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

      <nav
        aria-label="パンくず"
        className="hidden min-w-0 overflow-hidden md:block"
      >
        <ol className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted">
          <li>卒業研究</li>
          <li aria-hidden="true" className="text-faint">
            /
          </li>
          <li className="min-w-0 truncate font-medium text-ink-2">
            {projectName}
          </li>
          <li aria-hidden="true" className="text-faint">
            /
          </li>
          <li className="min-w-0 truncate font-medium text-ink-2">
            {crumbTitle}
          </li>
        </ol>
      </nav>

      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
        <div
          role="group"
          aria-label="ビュー切替"
          className="hidden shrink-0 items-center gap-0.5 rounded-panel border border-line bg-surface-2 p-0.5 lg:flex"
        >
          {VIEWS.map((view) => {
            const isCurrent = view.id === "chat";
            const className = cn(
              "rounded-button px-2.5 py-1 text-[10px] font-medium",
              isCurrent
                ? "bg-surface text-blue-ink shadow-card"
                : view.href
                  ? "text-muted hover:bg-surface-2 hover:text-ink-2"
                  : "cursor-not-allowed text-muted",
            );
            if (view.href) {
              return (
                <Link
                  key={view.id}
                  href={view.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={className}
                >
                  {view.label}
                </Link>
              );
            }
            return (
              <button
                key={view.id}
                type="button"
                aria-disabled="true"
                title="議論ログは対話画面の回答カードで確認できます"
                className={className}
              >
                {view.label}
              </button>
            );
          })}
        </div>

        <DrawerToggles />

        <span
          className="hidden shrink-0 items-center gap-1.5 rounded-chip border border-line bg-surface px-2 py-1 font-mono text-[9px] text-ink-2 sm:inline-flex"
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
      </div>
    </header>
  );
}
