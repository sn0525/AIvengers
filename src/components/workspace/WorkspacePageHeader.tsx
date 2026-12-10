import Link from "next/link";
import { BarChart3, BookOpen, MessageSquare, Package, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV = [
  { id: "workspace", href: "/", label: "対話", icon: MessageSquare },
  { id: "library", href: "/library", label: "資料", icon: BookOpen },
  { id: "artifacts", href: "/artifacts", label: "成果物・決定", icon: Package },
  { id: "research", href: "/research", label: "研究", icon: BarChart3 },
] as const;

export type WorkspacePageId = (typeof NAV)[number]["id"];

export function WorkspacePageHeader({
  current,
  title,
  description,
}: {
  current: WorkspacePageId;
  title: string;
  description: string;
}) {
  return (
    <header className="shrink-0 border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-button"
          aria-label="AIvengers ワークスペースへ"
        >
          <span
            className="flex size-8 items-center justify-center rounded-button bg-blue text-surface"
            aria-hidden="true"
          >
            <Sparkles size={16} strokeWidth={2} />
          </span>
          <span className="text-[15px] font-bold tracking-tight text-ink">
            AIvengers
          </span>
        </Link>
        <span aria-hidden="true" className="text-faint">
          /
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-bold text-ink">{title}</h1>
          <p className="truncate text-[10px] text-muted">{description}</p>
        </div>
        <nav aria-label="画面" className="ml-auto flex flex-wrap items-center gap-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isCurrent = item.id === current;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-button px-2.5 py-1.5 text-[10px] font-medium transition-colors",
                  isCurrent
                    ? "bg-blue-soft text-blue-ink"
                    : "text-muted hover:bg-surface-2 hover:text-ink-2",
                )}
              >
                <Icon size={12} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
