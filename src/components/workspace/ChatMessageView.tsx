'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  WORKSPACE_AGENTS,
  WORKSPACE_AGENT_COLOR_CLASS,
  getWorkspaceAgent,
} from '@/lib/workspace/agents';
import type { WorkspaceChatMessage } from '@/lib/workspace/chat-types';
import type { RagSearchMode } from '@/lib/workspace/rag-types';
import type { ChatAgentProgress } from '@/hooks/useChatStream';
import { cn } from '@/lib/utils/cn';
import { copyText } from '@/lib/utils/clipboard';
import { useWorkspaceAnswer } from './WorkspaceAnswerProvider';
import { AnswerSaveDialog } from './AnswerSaveDialog';
import {
  DiscussionLog,
  MarkdownContent,
  MultiAgentStrip,
  ReasoningPanel,
  SingleAgentStrip,
} from './ChatAgentStrip';

type AnswerStatus = 'streaming' | 'done' | 'stopped' | 'error';

export type DisplayMessage = WorkspaceChatMessage & {
  localStatus?: AnswerStatus;
  mode?: 'single' | 'multi';
  agents?: ChatAgentProgress[];
  searchMode?: RagSearchMode;
  sourceCount?: number;
};

const DEFAULT_EXPERT_ID = 'architect';

const TIME_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

export function formatTime(value: string): string {
  return TIME_FORMATTER.format(new Date(value));
}

function resolveAgent(expertId: string | null) {
  if (expertId === 'general') return getWorkspaceAgent('general');
  return (
    WORKSPACE_AGENTS.find((agent) => agent.id === expertId) ??
    getWorkspaceAgent(DEFAULT_EXPERT_ID)
  );
}

const STATUS_LABEL: Record<AnswerStatus, string> = {
  streaming: '回答中',
  done: '完了',
  stopped: '停止',
  error: '失敗',
};

const STATUS_CLASS: Record<AnswerStatus, string> = {
  streaming: 'bg-blue-soft text-blue-ink',
  done: 'bg-teal-soft text-teal',
  stopped: 'bg-amber-soft text-amber',
  error: 'bg-rose-soft text-rose',
};

export function UserMessage({ message }: { message: DisplayMessage }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <p className="text-[9px] text-muted">
        あなた · {formatTime(message.createdAt)}
      </p>
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-card border border-line-2 bg-surface-2 px-4 py-2.5 text-[12.5px] leading-[1.9] text-ink-2">
        {message.content}
      </p>
    </div>
  );
}

export function AnswerCard({ message }: { message: DisplayMessage }) {
  const agent = resolveAgent(message.expertId);
  const status: AnswerStatus = message.localStatus ?? 'done';
  const isStreaming = status === 'streaming';
  const headingId = `answer-heading-${message.id}`;
  const mode = message.mode ?? 'single';
  const isMulti = mode === 'multi';
  const agents = message.agents ?? [];
  const { activeMarker, showAnswer, selectCitation } =
    useWorkspaceAnswer();
  const citations = message.citations ?? [];
  const coverage = message.coverage ?? null;
  const hasCitations = citations.length > 0;
  const [saveMode, setSaveMode] = useState<'artifact' | 'decision' | null>(null);
  const [copied, setCopied] = useState(false);
  const canPersist =
    !isStreaming &&
    Boolean(message.content) &&
    message.id !== 'live-answer' &&
    !message.id.startsWith('local-');
  const handleCitationClick = (marker: number) => {
    showAnswer({
      messageId: message.id,
      citations,
      coverage,
      searchMode: message.searchMode ?? (hasCitations ? 'hybrid' : 'none'),
      sourceCount: message.sourceCount ?? citations.length,
    });
    selectCitation(marker);
  };

  return (
    <>
      <article
        aria-labelledby={headingId}
        aria-busy={isStreaming}
        className="rounded-card border border-line bg-surface shadow-card"
      >
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3">
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-chip text-[11px] font-bold text-surface',
            WORKSPACE_AGENT_COLOR_CLASS[agent.id],
          )}
          aria-hidden="true"
        >
          {agent.short}
        </span>
        <div className="min-w-0">
          <h2
            id={headingId}
            className="text-[13px] font-bold leading-[1.5] text-ink"
          >
            {agent.name} AI の回答
          </h2>
          <p className="text-[9px] text-muted">
            {isMulti ? 'マルチエージェント' : '単一 AI'} ·{' '}
            {formatTime(message.createdAt)}
          </p>
        </div>
        <span
          className={cn(
            'ml-auto inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-[9px] font-medium',
            STATUS_CLASS[status],
          )}
        >
          {STATUS_LABEL[status]}
        </span>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-chip px-2 py-0.5 text-[9px] font-medium',
            hasCitations
              ? 'bg-teal-soft text-teal'
              : 'bg-amber-soft text-amber',
          )}
          title={
            hasCitations
              ? `引用 ${citations.length} 件`
              : 'この回答には引用がありません'
          }
        >
          {hasCitations ? `根拠 ${citations.length} 件` : '根拠なし'}
        </span>
      </div>

      <div className="px-4 py-3.5">
        {isMulti ? (
          <MultiAgentStrip agents={agents} />
        ) : (
          <SingleAgentStrip
            agentId={message.expertId}
            status={status}
            tokensIn={message.tokensIn}
            tokensOut={message.tokensOut}
            latencyMs={message.latencyMs}
          />
        )}

        {isMulti ? <DiscussionLog agents={agents} /> : null}

        <ReasoningPanel
          reasoning={message.reasoning ?? ''}
          streaming={isStreaming}
        />

        <div className="mt-3">
          {message.content ? (
            <MarkdownContent
              content={message.content}
              citations={citations}
              activeCitation={activeMarker}
              onCitationClick={handleCitationClick}
            />
          ) : isStreaming ? (
            <p className="flex items-center gap-2 text-[11px] text-muted">
              <span
                className="size-1.5 animate-pulse rounded-full bg-blue"
                aria-hidden="true"
              />
              {isMulti
                ? '統合 AI が議論をまとめています…'
                : '考えています…'}
            </p>
          ) : null}
        </div>

        {status === 'stopped' ? (
          <p className="mt-3 rounded-panel bg-amber-soft px-2.5 py-1.5 text-[10px] text-amber">
            停止しました。ここまでの内容を保存しました。
          </p>
        ) : null}
        {status === 'error' ? (
          <p className="mt-3 rounded-panel bg-rose-soft px-2.5 py-1.5 text-[10px] text-rose">
            回答を完了できませんでした。再試行してください。
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <button
            type="button"
            disabled={!canPersist}
            title={
              canPersist
                ? "回答を成果物として保存します"
                : "保存できる回答がありません"
            }
            onClick={() => setSaveMode('artifact')}
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            成果物に保存
          </button>
          <button
            type="button"
            disabled={!canPersist}
            title={
              canPersist
                ? "回答から決定事項を作成します"
                : "保存できる回答がありません"
            }
            onClick={() => setSaveMode('decision')}
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            決定にする
          </button>
          {canPersist ? (
            <Link
              href={`/artifacts?tab=tasks&messageId=${encodeURIComponent(message.id)}`}
              className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              タスクに分解
            </Link>
          ) : (
            <button
              type="button"
              disabled
              title="保存できる回答がありません"
              className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
            >
              タスクに分解
            </button>
          )}
          <button
            type="button"
            disabled={!message.content}
            onClick={() => {
              void copyText(message.content).then((ok) => {
                if (ok) setCopied(true);
              });
            }}
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            {copied ? 'コピーしました' : 'コピー'}
          </button>
          {status !== 'streaming' ? (
            <span className="ml-auto font-mono text-[9px] text-muted">
              {message.tokensIn} in · {message.tokensOut} out
            </span>
          ) : null}
        </div>
      </div>
      </article>
      {saveMode ? (
        <AnswerSaveDialog
          mode={saveMode}
          sourceMessageId={message.id}
          content={message.content}
          expertLabel={agent.name}
          onClose={() => setSaveMode(null)}
        />
      ) : null}
    </>
  );
}
export function EmptyChatHint() {
  return (
    <div className="rounded-card border border-dashed border-line-2 bg-surface px-4 py-8 text-center">
      <p className="text-[12.5px] font-medium text-ink-2">
        質問を入力して会話を始めてください
      </p>
      <p className="mt-1 text-[10px] text-muted">
        設計 AI がプロジェクトの文脈をもとに回答します。
      </p>
    </div>
  );
}
