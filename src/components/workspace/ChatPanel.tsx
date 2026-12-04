import type { ReactNode } from "react";
import { Check, FolderPlus, Paperclip, Send } from "lucide-react";
import {
  WORKSPACE_AGENT_COLOR_CLASS,
  getWorkspaceAgent,
} from "@/lib/workspace/agents";
import type { WorkspaceContext } from "@/lib/workspace/repository";
import {
  mockAnswer,
  mockConversation,
  mockQuestion,
  mockSelectedAgentId,
} from "@/lib/workspace/mock";
import { cn } from "@/lib/utils/cn";

function AgentRunStrip() {
  const totalMs = mockAnswer.runs.reduce(
    (sum, run) => sum + run.durationMs,
    0,
  );

  return (
    <div className="rounded-panel border border-line bg-surface-2 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <p className="text-[10px] font-medium text-ink-2">
          エージェント実行
        </p>
        <p className="font-mono text-[9px] text-muted">
          合計 {(totalMs / 1000).toFixed(1)}s · 差し戻し 0 回
        </p>
      </div>
      <ol role="list" className="mt-2 flex flex-wrap gap-1">
        {mockAnswer.runs.map((run) => {
          const agent = getWorkspaceAgent(run.agentId);
          return (
            <li
              key={run.agentId}
              className="inline-flex items-center gap-1 rounded-chip border border-line bg-surface px-1.5 py-0.5"
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  WORKSPACE_AGENT_COLOR_CLASS[run.agentId],
                )}
                aria-hidden="true"
              />
              <span className="text-[9px] font-medium text-ink-2">
                {agent.name}
              </span>
              {run.status === "done" ? (
                <Check
                  size={9}
                  className="text-teal"
                  role="img"
                  aria-label="完了"
                />
              ) : null}
              <span className="font-mono text-[9px] text-muted">
                {(run.durationMs / 1000).toFixed(1)}s
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function renderWithCitations(text: string): ReactNode[] {
  return text.split(/(\[\d+\])/g).map((part, index) => {
    const match = /^\[(\d+)\]$/.exec(part);
    if (!match) {
      return part;
    }
    return (
      <span
        key={`citation-${match[1]}-${index}`}
        role="img"
        aria-label={`引用 ${match[1]}`}
        title={`引用 ${match[1]}`}
        className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-chip bg-blue-soft px-1 align-baseline font-mono text-[9px] font-bold text-blue-ink"
      >
        {match[1]}
      </span>
    );
  });
}

function AnswerBody({ content }: { content: string }) {
  return (
    <div className="space-y-2.5">
      {content.split(/\n{2,}/).map((paragraph, index) => (
        <p
          key={`paragraph-${index}`}
          className="text-[12.5px] leading-[1.9] text-ink-2"
        >
          {renderWithCitations(paragraph)}
        </p>
      ))}
    </div>
  );
}

export function ChatPanel({ context }: { context: WorkspaceContext | null }) {
  if (!context) {
    return (
      <section
        aria-labelledby="empty-project-heading"
        className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-10 sm:px-6"
      >
        <div className="w-full max-w-[560px] rounded-card border border-line bg-surface p-5 text-center shadow-card sm:p-7">
          <span
            className="mx-auto flex size-10 items-center justify-center rounded-button bg-blue-soft text-blue"
            aria-hidden="true"
          >
            <FolderPlus size={18} />
          </span>
          <h1
            id="empty-project-heading"
            className="mt-3 text-[19px] font-bold leading-[1.4] text-ink"
          >
            プロジェクトがありません
          </h1>
          <p className="mt-2 text-[12.5px] leading-[1.9] text-muted">
            研究用のプロジェクトを作成するには、ターミナルで次のコマンドを実行してください。
          </p>
          <code className="mt-3 inline-block max-w-full rounded-chip border border-line bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-ink-2">
            npm run db:seed:workspace
          </code>
          <p className="mt-2 text-[10px] text-muted">
            実行後にページを再読み込みしてください。
          </p>
        </div>
      </section>
    );
  }

  const integrator = getWorkspaceAgent("integrator");
  const selectedAgent = getWorkspaceAgent(mockSelectedAgentId);
  const activeStep = context.steps.find((step) => step.status === "active");

  return (
    <section
      aria-labelledby="chat-heading"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3">
        <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[10px] font-medium text-blue-ink">
          {activeStep?.name ?? "工程"}
        </span>
        <div className="min-w-0 flex-1">
          <h1
            id="chat-heading"
            className="truncate text-[19px] font-bold leading-[1.4] text-ink"
          >
            {mockConversation.title}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-muted">
            <span>開始 {mockConversation.startedAt}</span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span>参照 {mockConversation.referenceCount} 件</span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-teal">
              <Check size={11} aria-hidden="true" />
              {mockConversation.savedLabel}
            </span>
          </p>
        </div>
        <span className="rounded-chip border border-line bg-surface-2 px-2 py-0.5 text-[9px] text-muted">
          回答 1 件
        </span>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="会話"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-6 py-6">
          <div className="flex flex-col items-end gap-1">
            <p className="text-[9px] text-muted">
              あなた · {mockQuestion.createdAt}
            </p>
            <p className="max-w-[80%] rounded-card border border-line-2 bg-surface-2 px-4 py-2.5 text-[12.5px] leading-[1.9] text-ink-2">
              {mockQuestion.content}
            </p>
          </div>

          <article
            aria-labelledby="answer-heading"
            className="rounded-card border border-line bg-surface shadow-card"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-chip text-[11px] font-bold text-surface",
                  WORKSPACE_AGENT_COLOR_CLASS[integrator.id],
                )}
                aria-hidden="true"
              >
                {integrator.short}
              </span>
              <div className="min-w-0">
                <h2
                  id="answer-heading"
                  className="text-[13px] font-bold leading-[1.5] text-ink"
                >
                  {integrator.name} AI の回答
                </h2>
                <p className="text-[9px] text-muted">
                  5 体の検討を統合 · {mockAnswer.createdAt}
                </p>
              </div>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-chip bg-teal-soft px-2 py-0.5 text-[9px] font-medium text-teal">
                <Check size={10} aria-hidden="true" />
                根拠あり
              </span>
            </div>
            <div className="px-4 py-3.5">
              <AgentRunStrip />
              <div className="mt-3">
                <AnswerBody content={mockAnswer.content} />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                <button
                  type="button"
                  disabled
                  title="成果物への保存は準備中です"
                  className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
                >
                  成果物に保存
                </button>
                <button
                  type="button"
                  disabled
                  title="決定への登録は準備中です"
                  className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
                >
                  決定にする
                </button>
                <button
                  type="button"
                  disabled
                  title="コピーは準備中です"
                  className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
                >
                  コピー
                </button>
                <span className="ml-auto font-mono text-[9px] text-muted">
                  {mockAnswer.usage.promptTokens} in ·{" "}
                  {mockAnswer.usage.completionTokens} out
                </span>
              </div>
            </div>
          </article>
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-6 py-4">
        <div className="mx-auto w-full max-w-[900px]">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-chip border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  WORKSPACE_AGENT_COLOR_CLASS[selectedAgent.id],
                )}
                aria-hidden="true"
              />
              {selectedAgent.name} AI
            </span>
            <span className="rounded-chip bg-teal-soft px-2 py-0.5 text-[9px] font-medium text-teal">
              根拠必須 ON
            </span>
            <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[9px] font-medium text-blue-ink">
              マルチ ON
            </span>
            <span className="ml-auto text-[9px] text-muted">
              ⌘↵ で送信
            </span>
          </div>
          <div className="rounded-panel border border-line bg-surface-2 p-2.5 focus-within:border-blue">
            <textarea
              aria-label="質問"
              rows={3}
              placeholder="質問を入力してください"
              className="block w-full resize-none bg-transparent px-1 py-0.5 text-[12.5px] leading-[1.9] text-ink placeholder:text-faint"
            />
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                disabled
                title="送信は準備中です"
                aria-label="ファイルを添付"
                className="flex size-7 items-center justify-center rounded-button text-muted disabled:cursor-not-allowed disabled:text-faint"
              >
                <Paperclip size={13} aria-hidden="true" />
              </button>
              <span className="text-[9px] text-muted">
                送信は準備中です
              </span>
              <button
                type="button"
                disabled
                title="送信は準備中です"
                className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
              >
                <Send size={12} aria-hidden="true" />
                送信
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
