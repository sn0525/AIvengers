'use client';

import { Paperclip, Send, Square, Users } from 'lucide-react';
import {
  WORKSPACE_AGENT_COLOR_CLASS,
  type WorkspaceAgent,
} from '@/lib/workspace/agents';
import type {
  ChatAgentProgress,
  ChatRunMode,
  ChatStreamError,
  ChatStreamStatus,
} from '@/hooks/useChatStream';
import { cn } from '@/lib/utils/cn';

export function ChatComposer({
  mode,
  onModeChange,
  useRag,
  onToggleRag,
  selectedAgent,
  ragHint,
  ragHintTitle,
  status,
  error,
  isStreaming,
  content,
  reasoning,
  agents,
  input,
  onInputChange,
  onSend,
  onStop,
  onRetry,
  canRetry,
}: {
  mode: ChatRunMode;
  onModeChange: (mode: ChatRunMode) => void;
  useRag: boolean;
  onToggleRag: () => void;
  selectedAgent: WorkspaceAgent;
  ragHint: string;
  ragHintTitle?: string;
  status: ChatStreamStatus;
  error: ChatStreamError | null;
  isStreaming: boolean;
  content: string;
  reasoning: string;
  agents: ChatAgentProgress[];
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onRetry: () => void;
  canRetry: boolean;
}) {
  const showStoppedNotice =
    status === 'stopped' &&
    !content &&
    !reasoning &&
    !agents.some((agent) => agent.status !== 'waiting');

  return (
    <div
      className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6 sm:py-4"
      aria-busy={isStreaming}
    >
      <div className="mx-auto w-full max-w-[900px]">
        {error ? (
          <div
            role="alert"
            className="mb-2 flex flex-wrap items-center gap-2 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-rose">{error.message}</p>
              <p className="font-mono text-[9px] text-rose">{error.code}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              disabled={!canRetry || isStreaming}
              className="rounded-button border border-rose/30 bg-surface px-2.5 py-1 text-[10px] font-medium text-rose disabled:cursor-not-allowed disabled:text-faint"
            >
              再試行
            </button>
          </div>
        ) : null}

        {showStoppedNotice ? (
          <p className="mb-2 rounded-panel bg-amber-soft px-3 py-1.5 text-[10px] text-amber">
            停止しました。ここまでの内容を保存しました。
          </p>
        ) : null}

        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="実行モード"
            className="flex shrink-0 items-center gap-0.5 rounded-panel border border-line bg-surface-2 p-0.5"
          >
            <button
              type="button"
              aria-pressed={mode === 'single'}
              disabled={isStreaming}
              onClick={() => onModeChange('single')}
              className={cn(
                'rounded-button px-2.5 py-1 text-[10px] font-medium disabled:cursor-not-allowed',
                mode === 'single'
                  ? 'bg-surface text-blue-ink shadow-card'
                  : 'text-muted',
              )}
            >
              単一 AI
            </button>
            <button
              type="button"
              aria-pressed={mode === 'multi'}
              disabled={isStreaming}
              onClick={() => onModeChange('multi')}
              className={cn(
                'rounded-button px-2.5 py-1 text-[10px] font-medium disabled:cursor-not-allowed',
                mode === 'multi'
                  ? 'bg-surface text-blue-ink shadow-card'
                  : 'text-muted',
              )}
            >
              マルチ
            </button>
          </div>
          {mode === 'single' ? (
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
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-chip border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2">
              <Users size={12} className="text-muted" aria-hidden="true" />
              5 体の専門 AI
            </span>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={useRag}
            aria-label="RAG を切り替える"
            disabled={isStreaming}
            onClick={onToggleRag}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-chip border px-2 py-1 text-[10px] font-medium disabled:cursor-not-allowed',
              useRag
                ? 'border-teal/30 bg-teal-soft text-teal'
                : 'border-line bg-surface-2 text-muted',
            )}
          >
            <span>RAG</span>
            <span className="font-mono text-[9px]">{useRag ? 'ON' : 'OFF'}</span>
            <span
              className={cn(
                'flex h-3.5 w-6 items-center rounded-full p-0.5 transition-colors',
                useRag ? 'bg-teal' : 'bg-line-2',
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  'size-2.5 rounded-full bg-surface transition-transform',
                  useRag ? 'translate-x-2.5' : 'translate-x-0',
                )}
              />
            </span>
          </button>
          <span className="text-[9px] text-muted" title={ragHintTitle}>
            {ragHint}
          </span>
          <span className="ml-auto text-[9px] text-muted">⌘↵ で送信</span>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSend();
          }}
        >
          <div className="rounded-panel border border-line bg-surface-2 p-2.5 focus-within:border-blue">
            <label htmlFor="chat-question" className="sr-only">
              質問
            </label>
            <textarea
              id="chat-question"
              rows={3}
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={(event) => {
                const composing =
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229;
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !composing
                ) {
                  event.preventDefault();
                  onSend();
                }
              }}
              disabled={isStreaming}
              maxLength={4000}
              placeholder="質問を入力してください（Enterで送信 / Shift+Enterで改行）"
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
              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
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
  );
}

