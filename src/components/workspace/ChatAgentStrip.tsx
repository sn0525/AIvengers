'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  WORKSPACE_AGENTS,
  WORKSPACE_AGENT_COLOR_CLASS,
  getWorkspaceAgent,
} from '@/lib/workspace/agents';
import type { ChatAgentProgress, ChatAgentStatus } from '@/hooks/useChatStream';
import type { WorkspaceCitation } from '@/lib/workspace/rag-types';
import { cn } from '@/lib/utils/cn';

type AnswerStatus = 'streaming' | 'done' | 'stopped' | 'error';

const DEFAULT_EXPERT_ID = 'se';

function resolveAgent(expertId: string | null) {
  if (expertId === 'general') return getWorkspaceAgent('general');
  return (
    WORKSPACE_AGENTS.find((agent) => agent.id === expertId) ??
    getWorkspaceAgent(DEFAULT_EXPERT_ID)
  );
}

const AGENT_STATUS_TEXT: Record<AnswerStatus, string> = {
  streaming: '実行中',
  done: '完了',
  stopped: '停止',
  error: '失敗',
};

const AGENT_STATUS_CLASS: Record<AnswerStatus, string> = {
  streaming: 'text-blue',
  done: 'text-teal',
  stopped: 'text-amber',
  error: 'text-rose',
};

const MULTI_STATUS_LABEL: Record<ChatAgentStatus, string> = {
  waiting: '待機',
  running: '実行中',
  done: '完了',
  failed: '失敗',
  skipped: 'スキップ',
};

const MULTI_STATUS_CLASS: Record<ChatAgentStatus, string> = {
  waiting: 'text-muted',
  running: 'text-blue',
  done: 'text-teal',
  failed: 'text-rose',
  skipped: 'text-faint',
};

export function MarkdownContent({
  content,
  citations = [],
  activeCitation = null,
  onCitationClick,
}: {
  content: string;
  citations?: readonly WorkspaceCitation[];
  activeCitation?: number | null;
  onCitationClick?: (marker: number) => void;
}) {
  const citationMarkers = new Set(
    citations.map((citation) => citation.marker),
  );
  const renderedContent =
    citationMarkers.size > 0
      ? content.replace(/\[(\d+)\]/g, (match, value) => {
          const marker = Number(value);
          return citationMarkers.has(marker)
            ? `[${marker}](#citation-${marker})`
            : match;
        })
      : content;

  return (
    <div className="min-w-0 space-y-2 text-[13px] leading-[1.9] text-ink-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h3 className="mt-3 text-[14px] font-bold leading-[1.5] text-ink first:mt-0">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3 className="mt-3 text-[13px] font-bold leading-[1.5] text-ink first:mt-0">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h3 className="mt-2.5 text-[12.5px] font-bold leading-[1.5] text-ink first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-[12.5px] leading-[1.9]">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-bold text-ink">{children}</strong>
          ),
          code: ({ className, children }) => {
            const isBlock =
              typeof className === 'string' && className.includes('language-');
            return (
              <code
                className={cn(
                  'font-mono text-[11px]',
                  isBlock
                    ? 'block'
                    : 'rounded-chip bg-surface-2 px-1 py-0.5',
                )}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-2 overflow-x-auto rounded-panel bg-surface-2 p-3 font-mono text-[11px] leading-[1.7]">
              {children}
            </pre>
          ),
          a: ({ children, href }) => {
            if (typeof href === 'string' && href.startsWith('#citation-')) {
              const marker = Number(href.slice('#citation-'.length));
              if (
                Number.isInteger(marker) &&
                citationMarkers.has(marker)
              ) {
                const label = `[${marker}]`;
                const chipClass = cn(
                  'mx-0.5 inline-flex min-h-5 min-w-5 cursor-pointer items-center justify-center rounded-chip px-1.5 py-0.5 align-baseline text-[10px] font-bold leading-[1.4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/40',
                  activeCitation === marker
                    ? 'bg-blue text-surface'
                    : 'bg-blue-soft text-blue-ink hover:bg-blue-soft/70',
                );
                if (onCitationClick) {
                  return (
                    <button
                      id={`citation-chip-${marker}`}
                      type="button"
                      aria-label={`引用 ${marker} を表示`}
                      aria-pressed={activeCitation === marker}
                      onClick={() => onCitationClick(marker)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onCitationClick(marker);
                        }
                      }}
                      className={chipClass}
                    >
                      {label}
                    </button>
                  );
                }
                return <span className={chipClass}>{label}</span>;
              }
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-blue-ink underline underline-offset-2"
              >
                {children}
              </a>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-line-2 pl-3 text-muted">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-line bg-surface-2 px-2 py-1 text-left font-medium text-ink-2">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-line px-2 py-1 align-top">
              {children}
            </td>
          ),
          hr: () => <hr className="my-3 border-line" />,
        }}
      >
        {renderedContent}
      </ReactMarkdown>
    </div>
  );
}

export function ReasoningPanel({
  reasoning,
  streaming,
}: {
  reasoning: string;
  streaming: boolean;
}) {
  if (!reasoning) return null;
  return (
    <details className="mt-3 rounded-panel border border-line bg-surface-2 px-3 py-2">
      <summary className="cursor-pointer text-[10px] font-medium text-muted">
        思考の過程{streaming ? '（生成中）' : ''}
      </summary>
      <div className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap border-t border-line pt-2 text-[11px] leading-[1.8] text-muted">
        {reasoning}
      </div>
    </details>
  );
}
export function SingleAgentStrip({
  agentId,
  status,
  tokensIn,
  tokensOut,
  latencyMs,
}: {
  agentId: string | null;
  status: AnswerStatus;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number | null;
}) {
  const agent = resolveAgent(agentId);
  return (
    <div className="rounded-panel border border-line bg-surface-2 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <p className="text-[10px] font-medium text-ink-2">
          エージェント実行
        </p>
        <p className="font-mono text-[9px] text-muted">単一 AI</p>
      </div>
      <ol role="list" className="mt-2 flex flex-wrap gap-1">
        <li className="inline-flex items-center gap-1.5 rounded-chip border border-line bg-surface px-1.5 py-0.5">
          <span
            className={cn(
              'size-1.5 rounded-full',
              WORKSPACE_AGENT_COLOR_CLASS[agent.id],
              status === 'streaming' && 'animate-pulse',
            )}
            aria-hidden="true"
          />
          <span className="text-[9px] font-medium text-ink-2">
            {agent.name}
          </span>
          <span
            className={cn(
              'text-[9px] font-medium',
              AGENT_STATUS_CLASS[status],
            )}
          >
            {AGENT_STATUS_TEXT[status]}
          </span>
          {latencyMs !== null ? (
            <span className="font-mono text-[9px] text-muted">
              {(latencyMs / 1000).toFixed(1)}s
            </span>
          ) : null}
          {status !== 'streaming' ? (
            <span className="font-mono text-[9px] text-muted">
              {tokensIn} in · {tokensOut} out
            </span>
          ) : null}
        </li>
      </ol>
    </div>
  );
}

export function MultiAgentStrip({ agents }: { agents: ChatAgentProgress[] }) {
  const byId = new Map(agents.map((agent) => [agent.expertId, agent]));
  const active = agents.find((agent) => agent.status === 'running');
  const pending = agents.some((agent) => agent.status === 'waiting');

  return (
    <details
      className="rounded-panel border border-line bg-surface-2 p-2.5"
      open={active || pending ? true : undefined}
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-1 [&::-webkit-details-marker]:hidden">
        <p className="text-[10px] font-medium text-ink-2">
          エージェント実行
          <span className="ml-1 font-normal text-muted">
            {active ? `${resolveAgent(active.expertId).name} AI 実行中` : pending ? '準備中' : '実行完了'}
          </span>
        </p>
        <p className="font-mono text-[9px] text-muted">5 体 · 6 段</p>
      </summary>
      <ol
        role="list"
        aria-label="エージェントの実行状況"
        className="mt-2 space-y-1"
      >
        {WORKSPACE_AGENTS.map((agent, index) => {
          const progress = byId.get(agent.id);
          const status: ChatAgentStatus = progress?.status ?? 'waiting';
          const latency = progress?.latencyMs ?? null;
          return (
            <li
              key={agent.id}
              className="flex flex-wrap items-center gap-1.5 rounded-chip bg-surface px-2 py-1"
            >
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-chip text-[9px] font-bold text-surface',
                  WORKSPACE_AGENT_COLOR_CLASS[agent.id],
                  (status === 'waiting' || status === 'skipped') &&
                    'opacity-40',
                )}
                aria-hidden="true"
              >
                {agent.short}
              </span>
              <span className="font-mono text-[9px] text-faint">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="text-[9px] font-medium text-ink-2">
                {agent.name}
              </span>
              <span
                className={cn(
                  'text-[9px] font-medium',
                  MULTI_STATUS_CLASS[status],
                )}
              >
                {MULTI_STATUS_LABEL[status]}
              </span>
              {status === 'running' ? (
                <span
                  className="size-1.5 animate-pulse rounded-full bg-blue"
                  aria-hidden="true"
                />
              ) : null}
              <span className="ml-auto font-mono text-[9px] text-muted">
                {latency !== null
                  ? `${(latency / 1000).toFixed(1)}s`
                  : '—'}
              </span>
              {status === 'done' || status === 'failed' ? (
                <span className="font-mono text-[9px] text-muted">
                  {progress?.tokensIn ?? 0} in ·{' '}
                  {progress?.tokensOut ?? 0} out
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function DiscussionLog({ agents }: { agents: ChatAgentProgress[] }) {
  const byId = new Map(agents.map((agent) => [agent.expertId, agent]));
  const intermediate = WORKSPACE_AGENTS.filter(
    (agent) => agent.id !== 'pm_final',
  );

  return (
    <details
      open
      className="mt-3 rounded-panel border border-line bg-surface-2 px-3 py-2"
    >
      <summary className="cursor-pointer text-[11px] font-semibold text-ink-2">
        5体チームの議論（PM・SE・UI/UX・DB・QA）
      </summary>
      <div className="mt-2 space-y-3 border-t border-line pt-2">
        {intermediate.map((agent) => {
          const progress = byId.get(agent.id);
          const status: ChatAgentStatus = progress?.status ?? 'waiting';
          return (
            <section key={agent.id} aria-label={`${agent.name} AI の出力`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-chip text-[9px] font-bold text-surface',
                    WORKSPACE_AGENT_COLOR_CLASS[agent.id],
                    (status === 'waiting' || status === 'skipped') &&
                      'opacity-40',
                  )}
                  aria-hidden="true"
                >
                  {agent.short}
                </span>
                <h3 className="text-[10px] font-bold text-ink-2">
                  {agent.name} AI
                </h3>
                <span
                  className={cn(
                    'text-[9px] font-medium',
                    MULTI_STATUS_CLASS[status],
                  )}
                >
                  {MULTI_STATUS_LABEL[status]}
                </span>
                {progress?.latencyMs !== null &&
                progress?.latencyMs !== undefined ? (
                  <span className="ml-auto font-mono text-[9px] text-muted">
                    {(progress.latencyMs / 1000).toFixed(1)}s
                  </span>
                ) : null}
              </div>
              {progress?.content ? (
                <div className="mt-1.5 border-l-2 border-line-2 pl-2">
                  <MarkdownContent content={progress.content} />
                </div>
              ) : (
                <p className="mt-1 text-[10px] text-muted">
                  {status === 'failed'
                    ? 'この段は失敗しました。'
                    : status === 'skipped'
                      ? '実行されませんでした。'
                      : '出力を待っています。'}
                </p>
              )}
            </section>
          );
        })}
      </div>
    </details>
  );
}

