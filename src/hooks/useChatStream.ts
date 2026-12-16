'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseChatSseBuffer,
  type ChatSseEvent,
} from '@/lib/workspace/chat-sse';
import { WORKSPACE_AGENTS } from '@/lib/workspace/agents';
import type { ChatUsage } from '@/lib/workspace/chat-types';
import type {
  RagSearchMode,
  WorkspaceCitation,
  WorkspaceCoverage,
} from '@/lib/workspace/rag-types';

export type ChatStreamStatus =
  | 'idle'
  | 'streaming'
  | 'done'
  | 'stopped'
  | 'error';

export type ChatRunMode = 'single' | 'multi';

export type ChatAgentStatus =
  | 'waiting'
  | 'running'
  | 'done'
  | 'failed'
  | 'skipped';

export type ChatAgentProgress = {
  expertId: string;
  ordinal: number;
  status: ChatAgentStatus;
  content: string;
  reasoning: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number | null;
};

export type ChatFinishResult = {
  status: 'done' | 'stopped' | 'error';
  runId: string | null;
  messageId: string | null;
  expertId: string;
  mode: ChatRunMode;
  agents: ChatAgentProgress[];
  content: string;
  reasoning: string;
  usage: ChatUsage | null;
  citations: WorkspaceCitation[];
  coverage: WorkspaceCoverage | null;
  searchMode: RagSearchMode;
  sourceCount: number;
};

export type ChatStreamError = {
  code: string;
  message: string;
};

type UseChatStreamOptions = {
  conversationId: string;
  projectId: string;
  expertId: string;
  mode: ChatRunMode;
  useRag: boolean;
  speedMode?: boolean;
  referenceExpertKeys?: string[];
  experimentSessionId?: string | null;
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
  mode: requestedMode,
  useRag: requestedUseRag,
  speedMode = false,
  referenceExpertKeys,
  experimentSessionId,
  onFinish,
}: UseChatStreamOptions) {
  const [status, setStatus] = useState<ChatStreamStatus>('idle');
  const [content, setContent] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [error, setError] = useState<ChatStreamError | null>(null);
  const [usage, setUsage] = useState<ChatUsage | null>(null);
  const [messageId, setMessageId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [mode, setMode] = useState<ChatRunMode>(requestedMode);
  const [agents, setAgents] = useState<ChatAgentProgress[]>([]);
  const [citations, setCitations] = useState<WorkspaceCitation[]>([]);
  const [coverage, setCoverage] = useState<WorkspaceCoverage | null>(null);
  const [searchMode, setSearchMode] = useState<RagSearchMode>('none');
  const [sourceCount, setSourceCount] = useState(0);
  const [useRag, setUseRag] = useState(requestedUseRag);

  const abortRef = useRef<AbortController | null>(null);
  const lastMessageRef = useRef<string | null>(null);
  const lastModeRef = useRef<ChatRunMode>(requestedMode);
  const lastUseRagRef = useRef(requestedUseRag);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async (
      message: string,
      requestMode: ChatRunMode,
      requestUseRag: boolean,
      options: { retry?: boolean } = {},
    ) => {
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
      setMode(requestMode);
      setAgents([]);
      setCitations([]);
      setCoverage(null);
      setSearchMode('none');
      setSourceCount(0);
      setUseRag(requestUseRag);

      let contentLocal = '';
      let reasoningLocal = '';
      let usageLocal: ChatUsage | null = null;
      let messageIdLocal: string | null = null;
      let runIdLocal: string | null = null;
      let runModeLocal: ChatRunMode = requestMode;
      let citationsLocal: WorkspaceCitation[] = [];
      let coverageLocal: WorkspaceCoverage | null = null;
      let searchModeLocal: RagSearchMode = 'none';
      let sourceCountLocal = 0;
      let useRagLocal = requestUseRag;
      let streamError: ChatStreamError | null = null;
      let doneEvent = false;
      let finalized = false;
      const agentsLocal = new Map<string, ChatAgentProgress>();

      const syncAgents = () => {
        setAgents(
          [...agentsLocal.values()].sort((a, b) => a.ordinal - b.ordinal),
        );
      };

      const getAgentProgress = (
        agentId: string,
        ordinal = 0,
      ): ChatAgentProgress => {
        const existing = agentsLocal.get(agentId);
        if (existing) return existing;
        const created: ChatAgentProgress = {
          expertId: agentId,
          ordinal,
          status: 'waiting',
          content: '',
          reasoning: '',
          tokensIn: 0,
          tokensOut: 0,
          latencyMs: null,
        };
        agentsLocal.set(agentId, created);
        return created;
      };

      const updateAgent = (
        agentId: string,
        patch: Partial<ChatAgentProgress>,
      ) => {
        const current = getAgentProgress(agentId, patch.ordinal ?? 0);
        agentsLocal.set(agentId, { ...current, ...patch });
        syncAgents();
      };

      const initializeMultiAgents = () => {
        WORKSPACE_AGENTS.forEach((agent, index) => {
          if (agentsLocal.has(agent.id)) return;
          agentsLocal.set(agent.id, {
            expertId: agent.id,
            ordinal: index + 1,
            status: 'waiting',
            content: '',
            reasoning: '',
            tokensIn: 0,
            tokensOut: 0,
            latencyMs: null,
          });
        });
        syncAgents();
      };

      const buildFinalAgents = (): ChatAgentProgress[] => {
        if (
          runModeLocal !== 'multi' ||
          (runIdLocal === null && agentsLocal.size === 0)
        ) {
          return [];
        }
        return WORKSPACE_AGENTS.map((agent, index) => {
          const current = agentsLocal.get(agent.id);
          if (current) {
            if (current.status === 'waiting') {
              return { ...current, status: 'skipped' };
            }
            if (current.status === 'running') {
              return { ...current, status: 'failed' };
            }
            return current;
          }
          return {
            expertId: agent.id,
            ordinal: index + 1,
            status: 'skipped',
            content: '',
            reasoning: '',
            tokensIn: 0,
            tokensOut: 0,
            latencyMs: null,
          };
        });
      };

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
        setMode(runModeLocal);
        const finalAgents = buildFinalAgents();
        setAgents(finalAgents);
        abortRef.current = null;
        onFinishRef.current?.({
          status: finishStatus,
          runId: runIdLocal,
          messageId: messageIdLocal,
          expertId: runModeLocal === 'multi' ? 'pm_final' : expertId,
          mode: runModeLocal,
          agents: finalAgents,
          content: contentLocal,
          reasoning: reasoningLocal,
          usage: usageLocal,
          citations: citationsLocal,
          coverage: coverageLocal,
          searchMode: searchModeLocal,
          sourceCount: sourceCountLocal,
        });
      };

      const handleEvent = (event: ChatSseEvent) => {
        switch (event.event) {
          case 'run':
            runIdLocal = event.data.runId;
            setRunId(runIdLocal);
            runModeLocal =
              event.data.mode === 'multi' ? 'multi' : 'single';
            setMode(runModeLocal);
            if (typeof event.data.useRag === 'boolean') {
              useRagLocal = event.data.useRag;
              setUseRag(useRagLocal);
            }
            if (event.data.searchMode) {
              searchModeLocal = event.data.searchMode;
              setSearchMode(searchModeLocal);
            }
            if (typeof event.data.sourceCount === 'number') {
              sourceCountLocal = event.data.sourceCount;
              setSourceCount(sourceCountLocal);
            }
            if (runModeLocal === 'multi') {
              initializeMultiAgents();
            }
            break;
          case 'agent': {
            const agentStatus: ChatAgentStatus =
              event.data.status === 'start'
                ? 'running'
                : event.data.status;
            updateAgent(event.data.expertId, {
              ordinal: event.data.ordinal,
              status: agentStatus,
            });
            break;
          }
          case 'agent_end':
            updateAgent(event.data.expertId, {
              tokensIn: event.data.tokensIn,
              tokensOut: event.data.tokensOut,
              latencyMs: event.data.latencyMs,
            });
            break;
          case 'reasoning':
            if (runModeLocal === 'multi') {
              const current = agentsLocal.get(event.data.expertId);
              updateAgent(event.data.expertId, {
                reasoning: `${current?.reasoning ?? ''}${event.data.text}`,
              });
            }
            if (
              runModeLocal === 'single' ||
              event.data.expertId === 'pm_final'
            ) {
              reasoningLocal += event.data.text;
              setReasoning(reasoningLocal);
            }
            break;
          case 'delta':
            if (runModeLocal === 'multi') {
              const current = agentsLocal.get(event.data.expertId);
              updateAgent(event.data.expertId, {
                content: `${current?.content ?? ''}${event.data.text}`,
              });
            }
            if (
              runModeLocal === 'single' ||
              event.data.expertId === 'pm_final'
            ) {
              contentLocal += event.data.text;
              setContent(contentLocal);
            }
            break;
          case 'citations':
            citationsLocal = event.data.citations;
            coverageLocal = event.data.coverage;
            searchModeLocal = event.data.searchMode;
            sourceCountLocal = event.data.sourceCount;
            setCitations(citationsLocal);
            setCoverage(coverageLocal);
            setSearchMode(searchModeLocal);
            setSourceCount(sourceCountLocal);
            break;
          case 'done':
            usageLocal = event.data.usage;
            messageIdLocal = event.data.messageId;
            if (event.data.coverage) {
              coverageLocal = event.data.coverage;
              setCoverage(coverageLocal);
            }
            setUsage(usageLocal);
            setMessageId(messageIdLocal);
            doneEvent = true;
            break;
          case 'error':
            streamError = event.data;
            setError(streamError);
            break;
        }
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
            mode: requestMode,
            useRag: requestUseRag,
            speedMode,
            referenceExpertKeys: referenceExpertKeys ?? [],
            experimentSessionId: experimentSessionId ?? null,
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
            handleEvent(event);
          }
        }

        if (buffer.trim().length > 0) {
          const final = parseChatSseBuffer(`${buffer}\n\n`);
          for (const event of final.events) {
            handleEvent(event);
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
    [conversationId, expertId, projectId, experimentSessionId, referenceExpertKeys, speedMode],
  );

  const send = useCallback(
    async (message: string) => {
      lastMessageRef.current = message;
      lastModeRef.current = requestedMode;
      lastUseRagRef.current = requestedUseRag;
      await execute(message, requestedMode, requestedUseRag, {
        retry: false,
      });
    },
    [execute, requestedMode, requestedUseRag],
  );

  const retry = useCallback(async () => {
    const message = lastMessageRef.current;
    if (!message) return;
    await execute(
      message,
      lastModeRef.current,
      lastUseRagRef.current,
      { retry: true },
    );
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
    mode,
    agents,
    citations,
    coverage,
    searchMode,
    sourceCount,
    useRag,
    isStreaming: status === 'streaming',
  };
}
