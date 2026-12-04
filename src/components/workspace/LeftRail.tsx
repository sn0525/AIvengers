import {
  Check,
  Circle,
  CircleDot,
  FileText,
  Users,
} from "lucide-react";
import {
  WORKSPACE_AGENTS,
  WORKSPACE_AGENT_COLOR_CLASS,
} from "@/lib/workspace/agents";
import type {
  WorkspaceContext,
  WorkspaceContextStep,
} from "@/lib/workspace/repository";
import { mockSelectedAgentId } from "@/lib/workspace/mock";
import { cn } from "@/lib/utils/cn";

const STEP_ICON: Record<WorkspaceContextStep["status"], typeof Check> = {
  done: Check,
  active: CircleDot,
  todo: Circle,
};

const STEP_TEXT_CLASS: Record<WorkspaceContextStep["status"], string> = {
  done: "text-ink-2",
  active: "text-blue-ink",
  todo: "text-muted",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Tokyo",
});

function formatDate(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

export function LeftRail({ context }: { context: WorkspaceContext | null }) {
  const project = context?.project ?? null;
  const steps = context?.steps ?? [];
  const documents = context?.documents ?? [];
  const completedSteps = steps.filter(
    (step) => step.status === "done",
  ).length;
  const progress =
    steps.length > 0 ? Math.round((completedSteps / steps.length) * 100) : 0;

  return (
    <aside
      aria-label="プロジェクトと専門 AI"
      className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto overscroll-contain border-r border-line bg-rail px-4 py-5"
    >
      <section aria-labelledby="project-heading">
        <h2 id="project-heading" className="sr-only">
          プロジェクト
        </h2>
        <div className="rounded-card border border-line bg-surface p-3 shadow-card">
          <div className="flex items-start gap-2">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-button bg-blue-soft text-[9px] font-bold text-blue-ink"
              aria-hidden="true"
            >
              AI
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold leading-[1.4] text-ink">
                {project?.name ?? "プロジェクトがありません"}
              </p>
              <p className="mt-0.5 font-mono text-[9px] text-muted">
                {project
                  ? `開始 ${formatDate(project.createdAt)}`
                  : "ws_ データ未作成"}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-[1.6] text-muted">
            {project?.description ||
              "npm run db:seed:workspace で研究用のプロジェクトを作成できます。"}
          </p>
          <div className="mt-3 flex items-center justify-between text-[9px] text-muted">
            <span>進捗</span>
            <span className="font-mono text-ink-2">{progress}%</span>
          </div>
          <div
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label="プロジェクトの進捗"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`${progress}%`}
          >
            <div
              className="h-full rounded-full bg-blue"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between px-1">
          <h2
            id="steps-heading"
            className="text-[10px] font-bold tracking-[0.08em] text-muted"
          >
            工程
          </h2>
          <span className="font-mono text-[9px] text-faint">
            完了 {completedSteps} / {steps.length}
          </span>
        </div>
        <ol aria-labelledby="steps-heading" className="mt-1.5 space-y-0.5">
          {steps.map((step) => {
            const StepIcon = STEP_ICON[step.status];
            const isActive = step.status === "active";
            return (
              <li key={step.id}>
                <div
                  aria-current={isActive ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-button px-2 py-1.5",
                    isActive && "bg-blue-soft",
                  )}
                >
                  <StepIcon
                    size={12}
                    aria-hidden="true"
                    className={cn(
                      "shrink-0",
                      step.status === "done" && "text-teal",
                      step.status === "active" && "text-blue",
                      step.status === "todo" && "text-faint",
                    )}
                  />
                  <span
                    className={cn(
                      "text-[11px] font-medium",
                      STEP_TEXT_CLASS[step.status],
                    )}
                  >
                    {step.name}
                  </span>
                  <span className="ml-auto font-mono text-[9px] text-faint">
                    {String(step.ordinal).padStart(2, "0")}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section>
        <div className="flex items-center justify-between px-1">
          <h2
            id="agents-heading"
            className="text-[10px] font-bold tracking-[0.08em] text-muted"
          >
            専門 AI
          </h2>
          <span className="text-[9px] text-faint">
            {WORKSPACE_AGENTS.length} 体
          </span>
        </div>
        <ul aria-labelledby="agents-heading" className="mt-1.5 space-y-1">
          {WORKSPACE_AGENTS.map((agent) => {
            const isSelected = agent.id === mockSelectedAgentId;
            return (
              <li
                key={agent.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-button border px-2 py-1.5",
                  isSelected
                    ? "border-line bg-surface shadow-card"
                    : "border-transparent",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-chip text-[10px] font-bold text-surface",
                    WORKSPACE_AGENT_COLOR_CLASS[agent.id],
                  )}
                  aria-hidden="true"
                >
                  {agent.short}
                </span>
                <span className="text-[11px] font-medium text-ink-2">
                  {agent.name}
                </span>
                {isSelected ? (
                  <span className="ml-auto flex items-center gap-1 text-[9px] font-medium text-blue-ink">
                    <span
                      className="size-1.5 rounded-full bg-blue"
                      aria-hidden="true"
                    />
                    選択中
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="mt-2 flex items-center justify-between rounded-button border border-line bg-surface px-2.5 py-2">
          <span className="flex items-center gap-1.5 text-[10px] font-medium text-ink-2">
            <Users size={12} className="text-muted" aria-hidden="true" />
            マルチエージェント
          </span>
          <span className="flex items-center gap-1.5">
            <span className="text-[9px] font-medium text-teal">ON</span>
            <span
              className="flex h-4 w-7 items-center rounded-full bg-teal p-0.5"
              aria-hidden="true"
            >
              <span className="ml-auto size-3 rounded-full bg-surface" />
            </span>
          </span>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between px-1">
          <h2
            id="documents-heading"
            className="text-[10px] font-bold tracking-[0.08em] text-muted"
          >
            最近の資料
          </h2>
          <span className="font-mono text-[9px] text-faint">
            {documents.length} 件
          </span>
        </div>
        <ul aria-labelledby="documents-heading" className="mt-1.5 space-y-1">
          {documents.map((document) => (
            <li
              key={document.id}
              className="flex items-start gap-2 rounded-button px-2 py-1.5"
            >
              <FileText
                size={12}
                className="mt-0.5 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block truncate text-[10px] font-medium text-ink-2">
                  {document.title}
                </span>
                <span className="block text-[9px] text-muted">
                  {document.kind} · {document.chunkCount} チャンク
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
