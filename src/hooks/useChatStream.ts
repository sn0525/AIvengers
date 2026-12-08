'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { parseChatSseBuffer } from '@/lib/workspace/chat-sse';
import type { ChatUsage } from '@/lib/workspace/chat-types';

export type ChatStreamStatus =
  | 'idle'
  | 'streaming'
  | 'done'
  | 'stopped'
  | 'error';

export type ChatFinishResult = {
  status: 'done' | 'stopped' | 'error';
  runId: string | null;
  messageId: string | null;
  expertId: string;
  content: string;
  reasoning: string;
  usage: ChatUsage | null;
};

export type ChatStreamError = {
  code: string;
  message: string;
};

type UseChatStreamOptions = {
  conversationId: string;
  projectId: string;
  expertId: string;
  onFinish?: (result: ChatFinishResult) => void;
};

function readErrorPayload(value: unknown): ChatStreamError | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const record = error as { code?: unknown; message?: unknown };
  if (typeof record.code !== 'string' || typeof record.message !== 'string') {
    return null;
  }
  return { code: record.code, message: record.message };
}

export function useChatStream({
  conversationId,
  projectId,
  expertId,
  onFinish,
}: UseChatStreamOptions) {
  const [status, setStatus] = useState<ChatStreamStatus>('idle');
  const [content, setContent] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [error, setError] = useState<ChatStreamError | null>(null);
  const [usage, setUsage] = useState<ChatUsage | null>(null);
  const [messageId, setMessageId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastMessageRef = useRef<string | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async (message: string, options: { retry?: boolean } = {}) => {
      if (abortRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;

      setStatus('streaming');
      setContent('');
      setReasoning('');
      setError(null);
      setUsage(null);
      setMessageId(null);
      setRunId(null);

      let contentLocal = '';
      let reasoningLocal = '';
      let usageLocal: ChatUsage | null = null;
      let messageIdLocal: string | null = null;
      let runIdLocal: string | null = null;
      let streamError: ChatStreamError | null = null;
      let doneEvent = false;
      let finalized = false;

      const finalize = (
        finishStatus: 'done' | 'stopped' | 'error',
        finishError: ChatStreamError | null,
      ) => {
        if (finalized) return;
        finalized = true;
        if (finishError) setError(finishError);
        setStatus(finishStatus);
        setUsage(usageLocal);
        setMessageId(messageIdLocal);
        setRunId(runIdLocal);
        abortRef.current = null;
        onFinishRef.current?.({
          status: finishStatus,
          runId: runIdLocal,
          messageId: messageIdLocal,
          expertId,
          content: contentLocal,
          reasoning: reasoningLocal,
          usage: usageLocal,
        });
      };

      try {
        const response = await fetch('/api/workspace/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conversationId,
            projectId,
            message,
            expertId,
            retry: options.retry ?? false,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let httpError: ChatStreamError = {
            code: 'HTTP_ERROR',
            message: '送信に失敗しました。再試行してください。',
          };
          try {
            const payload: unknown = await response.json();
            httpError = readErrorPayload(payload) ?? httpError;
          } catch {
            // JSON 以外のエラーは既定メッセージを使う
          }
          finalize('error', httpError);
          return;
        }

        if (!response.body) {
          finalize('error', {
            code: 'STREAM_MISSING',
            message: '応答ストリームがありません。再試行してください。',
          });
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseChatSseBuffer(buffer);
          buffer = parsed.rest;

          for (const event of parsed.events) {
            switch (event.event) {
              case 'run':
                runIdLocal = event.data.runId;
                setRunId(runIdLocal);
                break;
              case 'reasoning':
                reasoningLocal += event.data.text;
                setReasoning(reasoningLocal);
                break;
              case 'delta':
                contentLocal += event.data.text;
                setContent(contentLocal);
                break;
              case 'done':
                usageLocal = event.data.usage;
                messageIdLocal = event.data.messageId;
                setUsage(usageLocal);
                setMessageId(messageIdLocal);
                doneEvent = true;
                break;
              case 'error':
                streamError = event.data;
                setError(streamError);
                break;
            }
          }
        }

        if (buffer.trim().length > 0) {
          const final = parseChatSseBuffer(`${buffer}\n\n`);
          for (const event of final.events) {
            if (event.event === 'delta') {
              contentLocal += event.data.text;
              setContent(contentLocal);
            } else if (event.event === 'reasoning') {
              reasoningLocal += event.data.text;
              setReasoning(reasoningLocal);
            } else if (event.event === 'done') {
              usageLocal = event.data.usage;
              messageIdLocal = event.data.messageId;
              doneEvent = true;
            } else if (event.event === 'error') {
              streamError = event.data;
              setError(streamError);
            }
          }
        }

        if (controller.signal.aborted) {
          finalize('stopped', null);
        } else if (streamError) {
          finalize('error', streamError);
        } else if (doneEvent && messageIdLocal) {
          finalize('done', null);
        } else {
          finalize('error', {
            code: 'STREAM_INTERRUPTED',
            message: '接続が切れました。ここまでの内容を保存しました。',
          });
        }
      } catch {
        if (controller.signal.aborted) {
          finalize('stopped', null);
        } else {
          finalize('error', {
            code: 'NETWORK_ERROR',
            message: '通信に失敗しました。再試行してください。',
          });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [conversationId, expertId, projectId],
  );

  const send = useCallback(
    async (message: string) => {
      lastMessageRef.current = message;
      await execute(message, { retry: false });
    },
    [execute],
  );

  const retry = useCallback(async () => {
    const message = lastMessageRef.current;
    if (!message) return;
    await execute(message, { retry: true });
  }, [execute]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return {
    send,
    retry,
    stop,
    status,
    content,
    reasoning,
    error,
    usage,
    messageId,
    runId,
    isStreaming: status === 'streaming',
  };
}
