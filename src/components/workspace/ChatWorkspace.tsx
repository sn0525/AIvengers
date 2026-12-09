'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { getWorkspaceAgent } from '@/lib/workspace/agents';
import type { WorkspaceChatMessage } from '@/lib/workspace/chat-types';
import type { WorkspaceContext } from '@/lib/workspace/repository';
import type { WorkspaceConversation } from '@/lib/workspace/chat-types';
import { useChatStream, type ChatFinishResult } from '@/hooks/useChatStream';
import { useWorkspaceMode } from './WorkspaceModeProvider';
import { useWorkspaceAnswer } from './WorkspaceAnswerProvider';
import {
  AnswerCard,
  EmptyChatHint,
  UserMessage,
  formatTime,
  type DisplayMessage,
} from './ChatMessageView';
import { ChatComposer } from './ChatComposer';

const DEFAULT_EXPERT_ID = 'architect';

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
  const { mode, setMode } = useWorkspaceMode();
  const { answer: latestAnswer, showAnswer } = useWorkspaceAnswer();
  const [useRag, setUseRag] = useState(true);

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
      const hasAgentProgress =
        result.mode === 'multi' &&
        result.agents.some((agent) => agent.status !== 'waiting');
      if (!result.content && !result.reasoning && !hasAgentProgress) return;
      const tokensIn =
        result.usage?.promptTokens ??
        result.agents.reduce((sum, agent) => sum + agent.tokensIn, 0);
      const tokensOut =
        result.usage?.completionTokens ??
        result.agents.reduce((sum, agent) => sum + agent.tokensOut, 0);
      const messageId =
        result.messageId ?? `local-assistant-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: messageId,
          conversationId: conversation.id,
          role: 'assistant',
          expertId: result.expertId,
          content: result.content,
          reasoning: result.reasoning || null,
          tokensIn,
          tokensOut,
          latencyMs: result.usage?.latencyMs ?? null,
          createdAt: new Date().toISOString(),
          localStatus: result.status,
          mode: result.mode,
          agents: result.agents,
          citations: result.citations,
          coverage: result.coverage,
          searchMode: result.searchMode,
          sourceCount: result.sourceCount,
        },
      ]);
      showAnswer({
        messageId,
        citations: result.citations,
        coverage: result.coverage,
        searchMode: result.searchMode,
        sourceCount: result.sourceCount,
      });
    },
    [conversation.id, showAnswer],
  );

  const chat = useChatStream({
    conversationId: conversation.id,
    projectId: context.project.id,
    expertId: selectedAgent.id,
    mode,
    useRag,
    onFinish: handleFinish,
  });

  useEffect(() => {
    const latest = [...initialMessages]
      .reverse()
      .find((message) => message.role === 'assistant');
    if (!latest) return;
    const citations = latest.citations ?? [];
    const hasEmbedding = context.documents.some(
      (document) => document.hasEmbedding,
    );
    showAnswer({
      messageId: latest.id,
      citations,
      coverage: latest.coverage ?? null,
      searchMode:
        citations.length > 0
          ? hasEmbedding
            ? 'hybrid'
            : 'lexical'
          : 'none',
      sourceCount: citations.length,
    });
  }, [initialMessages, context.documents, showAnswer]);

  useEffect(() => {
    if (!chat.isStreaming) return;
    showAnswer({
      messageId: chat.messageId ?? 'live-answer',
      citations: chat.citations,
      coverage: chat.coverage,
      searchMode: chat.searchMode,
      sourceCount: chat.sourceCount,
    });
  }, [
    chat.isStreaming,
    chat.citations,
    chat.coverage,
    chat.searchMode,
    chat.sourceCount,
    chat.messageId,
    showAnswer,
  ]);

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
  }, [messages, chat.content, chat.reasoning, chat.agents, chat.status]);

  const liveMessage: DisplayMessage | null = chat.isStreaming
    ? {
        id: 'live-answer',
        conversationId: conversation.id,
        role: 'assistant',
        expertId:
          chat.mode === 'multi' ? 'integrator' : selectedAgent.id,
        content: chat.content,
        reasoning: chat.reasoning || null,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: null,
        createdAt: new Date().toISOString(),
        localStatus: 'streaming',
        mode: chat.mode,
        agents: chat.agents,
        citations: chat.citations,
        coverage: chat.coverage,
        searchMode: chat.searchMode,
        sourceCount: chat.sourceCount,
      }
    : null;
  const hasDocuments = context.documents.length > 0;
  const hasEmbedding = context.documents.some(
    (document) => document.hasEmbedding,
  );
  const ragHint = !useRag
    ? 'RAG OFF'
    : chat.searchMode === 'lexical' || !hasDocuments || !hasEmbedding
      ? '語彙検索のみ'
      : 'ハイブリッド';
  const ragHintTitle = !hasDocuments
    ? '資料が0件です'
    : !hasEmbedding
      ? '埋め込みがありません。語彙検索のみ行います'
      : undefined;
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
      aria-busy={chat.isStreaming}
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
            <span>参照 {latestAnswer?.citations.length ?? 0} 件</span>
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

      <ChatComposer
        mode={mode}
        onModeChange={setMode}
        useRag={useRag}
        onToggleRag={() => setUseRag((current) => !current)}
        selectedAgent={selectedAgent}
        ragHint={ragHint}
        ragHintTitle={ragHintTitle}
        status={chat.status}
        error={chat.error}
        isStreaming={chat.isStreaming}
        content={chat.content}
        reasoning={chat.reasoning}
        agents={chat.agents}
        input={input}
        onInputChange={setInput}
        onSend={handleSend}
        onStop={chat.stop}
        onRetry={handleRetry}
        canRetry={Boolean(lastSentMessage)}
      />
    </section>
  );
}
