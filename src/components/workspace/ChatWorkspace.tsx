'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Paperclip, Send, Square } from 'lucide-react';
import {
  WORKSPACE_AGENTS,
  WORKSPACE_AGENT_COLOR_CLASS,
  getWorkspaceAgent,
} from '@/lib/workspace/agents';
import type {
  WorkspaceChatMessage,
  WorkspaceConversation,
} from '@/lib/workspace/chat-types';
import type { WorkspaceContext } from '@/lib/workspace/repository';
import { useChatStream, type ChatFinishResult } from '@/hooks/useChatStream';
import { cn } from '@/lib/utils/cn';

type AnswerStatus = 'streaming' | 'done' | 'stopped' | 'error';

type DisplayMessage = WorkspaceChatMessage & {
  localStatus?: AnswerStatus;
};

const DEFAULT_EXPERT_ID = 'architect';

const TIME_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function formatTime(value: string): string {
  return TIME_FORMATTER.format(new Date(value));
}

function resolveAgent(expertId: string | null) {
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

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="min-w-0 space-y-2 text-[12.5px] leading-[1.9] text-ink-2">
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
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-blue-ink underline underline-offset-2"
            >
              {children}
            </a>
          ),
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
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ReasoningPanel({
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

function UserMessage({ message }: { message: DisplayMessage }) {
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

function AnswerCard({ message }: { message: DisplayMessage }) {
  const agent = resolveAgent(message.expertId);
  const status: AnswerStatus = message.localStatus ?? 'done';
  const isStreaming = status === 'streaming';
  const headingId = `answer-heading-${message.id}`;

  return (
    <article
      aria-labelledby={headingId}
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
            単一 AI · {formatTime(message.createdAt)}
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
          className="inline-flex shrink-0 items-center gap-1 rounded-chip bg-amber-soft px-2 py-0.5 text-[9px] font-medium text-amber"
          title="RAG は P5' で実装予定です"
        >
          根拠なし
        </span>
      </div>

      <div className="px-4 py-3.5">
        <SingleAgentStrip
          agentId={message.expertId}
          status={status}
          tokensIn={message.tokensIn}
          tokensOut={message.tokensOut}
          latencyMs={message.latencyMs}
        />

        <ReasoningPanel
          reasoning={message.reasoning ?? ''}
          streaming={isStreaming}
        />

        <div className="mt-3">
          {message.content ? (
            <MarkdownContent content={message.content} />
          ) : isStreaming ? (
            <p className="flex items-center gap-2 text-[11px] text-muted">
              <span
                className="size-1.5 animate-pulse rounded-full bg-blue"
                aria-hidden="true"
              />
              考えています…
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
            disabled
            title="成果物への保存は P6' で実装予定です"
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            成果物に保存
          </button>
          <button
            type="button"
            disabled
            title="決定への登録は P6' で実装予定です"
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            決定にする
          </button>
          <button
            type="button"
            disabled
            title="コピーは P6' で実装予定です"
            className="rounded-button border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            コピー
          </button>
          {status !== 'streaming' ? (
            <span className="ml-auto font-mono text-[9px] text-muted">
              {message.tokensIn} in · {message.tokensOut} out
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function SingleAgentStrip({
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

export function ChatWorkspace({
  context,
  conversation,
  initialMessages,
}: {
  context: WorkspaceContext;
  conversation: WorkspaceConversation;
  initialMessages: WorkspaceChatMessage[];
}) {
  const selectedAgent = getWorkspaceAgent(DEFAULT_EXPERT_ID);
  const activeStep = context.steps.find((step) => step.status === 'active');

  const [messages, setMessages] = useState<DisplayMessage[]>(() =>
    initialMessages.map((message) => ({ ...message })),
  );
  const [input, setInput] = useState('');
  const [lastSentMessage, setLastSentMessage] = useState<string | null>(null);
  const [displayTitle, setDisplayTitle] = useState(() => {
    if (conversation.title !== '新しい会話') return conversation.title;
    const firstUser = initialMessages.find(
      (message) => message.role === 'user',
    );
    return firstUser ? firstUser.content.slice(0, 30) : conversation.title;
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleFinish = useCallback(
    (result: ChatFinishResult) => {
      if (!result.content && !result.reasoning) return;
      setMessages((prev) => [
        ...prev,
        {
          id: result.messageId ?? `local-assistant-${Date.now()}`,
          conversationId: conversation.id,
          role: 'assistant',
          expertId: result.expertId,
          content: result.content,
          reasoning: result.reasoning || null,
          tokensIn: result.usage?.promptTokens ?? 0,
          tokensOut: result.usage?.completionTokens ?? 0,
          latencyMs: result.usage?.latencyMs ?? null,
          createdAt: new Date().toISOString(),
          localStatus: result.status,
        },
      ]);
    },
    [conversation.id],
  );

  const chat = useChatStream({
    conversationId: conversation.id,
    projectId: context.project.id,
    expertId: selectedAgent.id,
    onFinish: handleFinish,
  });

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || chat.isStreaming) return;
    setInput('');
    setLastSentMessage(text);
    setDisplayTitle((prev) =>
      prev === '新しい会話' ? text.slice(0, 30) : prev,
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `local-user-${Date.now()}`,
        conversationId: conversation.id,
        role: 'user',
        expertId: null,
        content: text,
        reasoning: null,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    void chat.send(text);
  }, [chat, conversation.id, input]);

  const handleRetry = useCallback(() => {
    if (!lastSentMessage || chat.isStreaming) return;
    void chat.retry();
  }, [chat, lastSentMessage]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, chat.content, chat.reasoning, chat.status]);

  const liveMessage: DisplayMessage | null = chat.isStreaming
    ? {
        id: 'live-answer',
        conversationId: conversation.id,
        role: 'assistant',
        expertId: selectedAgent.id,
        content: chat.content,
        reasoning: chat.reasoning || null,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: null,
        createdAt: new Date().toISOString(),
        localStatus: 'streaming',
      }
    : null;
  const assistantCount =
    messages.filter((message) => message.role === 'assistant').length +
    (liveMessage ? 1 : 0);
  const liveStatus = chat.isStreaming
    ? '回答を生成しています'
    : chat.status === 'done'
      ? '回答が完了しました'
      : chat.status === 'stopped'
        ? '停止しました'
        : chat.status === 'error'
          ? 'エラーが発生しました'
          : '';

  return (
    <section
      aria-labelledby="chat-heading"
      className="flex min-h-0 flex-1 flex-col"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </p>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[10px] font-medium text-blue-ink">
          {activeStep?.name ?? '工程'}
        </span>
        <div className="min-w-0 flex-1">
          <h1
            id="chat-heading"
            className="truncate text-[19px] font-bold leading-[1.4] text-ink"
          >
            {displayTitle}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-muted">
            <span>開始 {formatTime(conversation.createdAt)}</span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span>参照 0 件</span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-teal">
              <Check size={11} aria-hidden="true" />
              {chat.isStreaming ? '保存中' : '自動保存済み'}
            </span>
          </p>
        </div>
        <span className="rounded-chip border border-line bg-surface-2 px-2 py-0.5 text-[9px] text-muted">
          回答 {assistantCount} 件
        </span>
      </div>

      <div
        ref={scrollRef}
        role="log"
        aria-live="off"
        aria-label="会話"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-4 py-5 sm:px-6 sm:py-6">
          {messages.map((message) =>
            message.role === 'user' ? (
              <UserMessage key={message.id} message={message} />
            ) : (
              <AnswerCard key={message.id} message={message} />
            ),
          )}
          {liveMessage ? (
            <AnswerCard key="live-answer" message={liveMessage} />
          ) : null}
          {messages.length === 0 && !liveMessage ? <EmptyChatHint /> : null}
        </div>
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6 sm:py-4">
        <div className="mx-auto w-full max-w-[900px]">
          {chat.error ? (
            <div
              role="alert"
              className="mb-2 flex flex-wrap items-center gap-2 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-rose">
                  {chat.error.message}
                </p>
                <p className="font-mono text-[9px] text-rose">
                  {chat.error.code}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetry}
                disabled={!lastSentMessage || chat.isStreaming}
                className="rounded-button border border-rose/30 bg-surface px-2.5 py-1 text-[10px] font-medium text-rose disabled:cursor-not-allowed disabled:text-faint"
              >
                再試行
              </button>
            </div>
          ) : null}

          {chat.status === 'stopped' &&
          !chat.content &&
          !chat.reasoning ? (
            <p className="mb-2 rounded-panel bg-amber-soft px-3 py-1.5 text-[10px] text-amber">
              停止しました。ここまでの内容を保存しました。
            </p>
          ) : null}

          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-chip border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2">
              <span
                className={cn(
                  'size-2 rounded-full',
                  WORKSPACE_AGENT_COLOR_CLASS[selectedAgent.id],
                )}
                aria-hidden="true"
              />
              {selectedAgent.name} AI
            </span>
            <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[9px] font-medium text-blue-ink">
              単一 AI
            </span>
            <span
              className="rounded-chip bg-amber-soft px-2 py-0.5 text-[9px] font-medium text-amber"
              title="RAG は P5' で実装予定です"
            >
              RAG なし
            </span>
            <span className="ml-auto text-[9px] text-muted">
              ⌘↵ で送信
            </span>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleSend();
            }}
          >
            <div className="rounded-panel border border-line bg-surface-2 p-2.5 focus-within:border-blue">
              <textarea
                aria-label="質問"
                rows={3}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.preventDefault();
                    handleSend();
                  }
                }}
                disabled={chat.isStreaming}
                maxLength={4000}
                placeholder="質問を入力してください（⌘↵ で送信）"
                className="block w-full resize-none bg-transparent px-1 py-0.5 text-[12.5px] leading-[1.9] text-ink placeholder:text-faint disabled:cursor-not-allowed disabled:text-faint"
              />
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  title="添付は P5' で実装予定です"
                  aria-label="ファイルを添付"
                  className="flex size-7 items-center justify-center rounded-button text-muted disabled:cursor-not-allowed disabled:text-faint"
                >
                  <Paperclip size={13} aria-hidden="true" />
                </button>
                <span className="font-mono text-[9px] text-muted">
                  {input.length} / 4000
                </span>
                {chat.isStreaming ? (
                  <button
                    type="button"
                    onClick={chat.stop}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-rose px-3 py-1.5 text-[10px] font-medium text-surface transition-colors hover:bg-rose/90"
                  >
                    <Square size={11} aria-hidden="true" />
                    停止
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface transition-colors hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
                  >
                    <Send size={12} aria-hidden="true" />
                    送信
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

function EmptyChatHint() {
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
