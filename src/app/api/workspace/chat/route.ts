import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AiError, streamChatCompletion } from '@/lib/ai/deepseek';
import type { ChatMessage } from '@/lib/ai/types';
import {
  WORKSPACE_AGENT_IDS,
  getWorkspaceAgent,
  type WorkspaceAgentId,
} from '@/lib/workspace/agents';
import { encodeSseEvent } from '@/lib/workspace/chat-sse';
import {
  createCitations,
  createMessage,
  createRun,
  createRunStep,
  finishRun,
  getConversation,
  getLastUserMessage,
  getOrCreateConversation,
  listCitationsForMessage,
  listConversationReferences,
  listMessages,
  countSpeedUserMessagesForConversation,
  updateConversationTitleIfDefault,
  type WorkspaceConversation,
  type WorkspaceRun,
  type WorkspaceRunMode,
} from '@/lib/workspace/chat-repository';
import {
  getExperimentSession,
  getOrCreateExperimentConversation,
  type ExperimentSession,
} from '@/lib/workspace/experiment-repository';
import {
  forcedSettings,
  type ExperimentCondition,
} from '@/lib/workspace/experiment-conditions';
import {
  buildWorkspaceSystemPrompt,
  toChatMessages,
} from '@/lib/workspace/prompts';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';
import {
  OrchestratorError,
  runWorkspaceAgents,
  type WorkspaceAgentRunResult,
} from '@/lib/workspace/orchestrator';
import {
  buildSources,
  citationCoverage,
  hybridSearch,
  parseCitations,
} from '@/lib/workspace/rag';
import type {
  RagSearchMode,
  RagSource,
  WorkspaceCitation,
  WorkspaceCoverage,
} from '@/lib/workspace/rag-types';

const requestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid(),
  message: z.string().trim().min(1).max(4000),
  expertId: z.enum(WORKSPACE_AGENT_IDS),
  mode: z.enum(['single', 'multi']).default('single'),
  useRag: z.boolean().default(false),
  speedMode: z.boolean().default(false),
  referenceExpertKeys: z
    .array(
      z.enum([
        'team',
        'pm',
        'se',
        'uiux',
        'db',
        'qa',
      ]),
    )
    .max(5)
    .optional(),
  experimentSessionId: z.string().uuid().nullable().optional(),
  retry: z.boolean().optional(),
});

const REFERENCE_MAX_TOTAL = 6000;
const REFERENCE_MAX_MESSAGE = 700;

function truncateReference(text: string, max = REFERENCE_MAX_MESSAGE): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function formatReferenceContext(
  references: Awaited<ReturnType<typeof listConversationReferences>>,
): string {
  const sections: string[] = [];
  let total = 0;
  for (const reference of references) {
    const label =
      reference.expertKey === 'team'
        ? '5体チーム'
        : `${getWorkspaceAgent(reference.expertKey).name} AI`;
    const lines = [`### ${label}`];
    for (const message of reference.messages) {
      if (message.role !== 'user' && message.role !== 'assistant') continue;
      const content = truncateReference(message.content);
      if (!content) continue;
      lines.push(
        `${message.role === 'user' ? 'ユーザー' : 'AI'}: ${content}`,
      );
    }
    if (lines.length === 1) continue;
    const text = lines.join('\n');
    if (total + text.length > REFERENCE_MAX_TOTAL) break;
    sections.push(text);
    total += text.length;
  }
  return sections.join('\n\n');
}

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

function toChatError(error: unknown): { code: string; message: string } {
  if (error instanceof AiError) {
    return { code: error.code, message: error.message };
  }
  return {
    code: 'INTERNAL_ERROR',
    message: '回答の生成に失敗しました',
  };
}

type SavedCitations = {
  citations: WorkspaceCitation[];
  coverage: WorkspaceCoverage;
};

async function saveAnswerCitations(
  messageId: string,
  content: string,
  sources: readonly RagSource[],
): Promise<SavedCitations> {
  const { markers, invalidCitationCount } = parseCitations(
    content,
    sources.length,
  );
  const coverage = citationCoverage(content, new Set(markers));
  if (invalidCitationCount > 0) {
    console.warn(
      'workspace chat: invalid citation markers',
      invalidCitationCount,
    );
  }

  try {
    await createCitations(
      messageId,
      markers.map((marker) => {
        const source = sources[marker - 1];
        return {
          chunkId: source.chunkId,
          marker,
          rank: source.rank,
          score: source.score,
          quote: source.quote,
        };
      }),
    );
    const citations = await listCitationsForMessage(messageId);
    return { citations, coverage };
  } catch (error) {
    console.error('workspace chat: citations failed', error);
    return { citations: [], coverage };
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const input = parsed.data;
  await initializeStoredApiKey();

  let context;
  try {
    context = await getWorkspaceContext(input.projectId);
  } catch (error) {
    console.error('workspace chat: context failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'プロジェクト情報を取得できませんでした');
  }
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  let experimentSession: ExperimentSession | null = null;
  let experimentCondition: ExperimentCondition | null = null;
  if (input.experimentSessionId) {
    try {
      experimentSession = await getExperimentSession(input.experimentSessionId);
    } catch (error) {
      console.error('workspace chat: experiment session failed', error);
      return jsonError(500, 'INTERNAL_ERROR', '実験セッションを取得できませんでした');
    }
    if (!experimentSession) {
      return jsonError(404, 'NOT_FOUND', '実験セッションが見つかりません');
    }
    if (experimentSession.status !== 'active') {
      return jsonError(409, 'SESSION_NOT_ACTIVE', '実験セッションが進行中ではありません');
    }
    experimentCondition = experimentSession.condition;
  }

  let conversation: WorkspaceConversation | null = null;
  try {
    conversation = experimentSession && experimentCondition
      ? await getOrCreateExperimentConversation(
          input.projectId,
          experimentSession.id,
          experimentCondition,
        )
      : input.conversationId
        ? await getConversation(input.conversationId, input.projectId)
        : await getOrCreateConversation(input.projectId);
  } catch (error) {
    console.error('workspace chat: conversation failed', error);
    return jsonError(500, 'INTERNAL_ERROR', '会話を準備できませんでした');
  }
  if (!conversation) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }

  const requestedProfessional =
    input.expertId === 'general' ? 'se' : input.expertId;
  let forcedExpertId: WorkspaceAgentId = input.expertId;
  let isMulti = input.mode === 'multi';
  let useRag = input.useRag;
  let runModeDb: WorkspaceRunMode = isMulti ? 'multi' : 'expert';

  if (experimentSession && experimentCondition) {
    const forced = forcedSettings(
      experimentCondition,
      requestedProfessional,
    );
    isMulti = forced.useMulti;
    useRag = forced.useRag;
    runModeDb = forced.mode;
    forcedExpertId =
      forced.expertId === 'general' ? 'general' : requestedProfessional;
  }

  const agent = getWorkspaceAgent(forcedExpertId);
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-flash';
  const startedAt = Date.now();

  // 再試行時、前回すでに保存済みのユーザーメッセージがあれば再利用する。
  // これにより、通信エラー後の再試行で質問が二重保存されるのを防ぐ。
  let reuseUserMessage = false;
  if (input.retry) {
    try {
      const lastUserMessage = await getLastUserMessage(conversation.id);
      reuseUserMessage = lastUserMessage?.content === input.message;
    } catch (error) {
      console.error('workspace chat: last user message failed', error);
      return jsonError(500, 'INTERNAL_ERROR', '会話履歴を取得できませんでした');
    }
  }

  if (input.speedMode && !input.retry) {
    try {
      const speedTurnCount =
        await countSpeedUserMessagesForConversation(conversation.id);
      if (speedTurnCount >= 5) {
        return jsonError(
          409,
          'SPEED_LIMIT_REACHED',
          'スピード開発では、このAIとのやりとりは5回までです。次のAIに進んでください。',
        );
      }
    } catch (error) {
      console.error('workspace chat: speed limit failed', error);
      return jsonError(500, 'INTERNAL_ERROR', '会話履歴を確認できませんでした');
    }
  }

  if (!reuseUserMessage) {
    try {
      await createMessage({
        conversationId: conversation.id,
        role: 'user',
        content: input.message,
        speedMode: input.speedMode,
      });
      await updateConversationTitleIfDefault(
        conversation.id,
        input.message.slice(0, 30),
      );
    } catch (error) {
      console.error('workspace chat: user message failed', error);
      return jsonError(500, 'INTERNAL_ERROR', 'メッセージを保存できませんでした');
    }
  }

  let history;
  try {
    history = await listMessages(conversation.id);
  } catch (error) {
    console.error('workspace chat: history failed', error);
    return jsonError(500, 'INTERNAL_ERROR', '会話履歴を取得できませんでした');
  }

  let sources: RagSource[] = [];
  let searchMode: RagSearchMode = 'none';
  if (useRag) {
    try {
      const outcome = await hybridSearch(context.project.id, input.message);
      sources = buildSources(outcome.results);
      searchMode = outcome.mode;
    } catch (error) {
      // RAG の失敗でチャットは止めない。資料なしで続行する。
      console.error('workspace chat: rag search failed', error);
    }
  }

  let referenceText = '';
  if (input.referenceExpertKeys && input.referenceExpertKeys.length > 0) {
    try {
      const references = await listConversationReferences(
        context.project.id,
        input.referenceExpertKeys,
        conversation.id,
      );
      referenceText = formatReferenceContext(references);
    } catch (error) {
      console.error('workspace chat: references failed', error);
    }
  }

  const systemPrompt = buildWorkspaceSystemPrompt(
    context,
    agent,
    sources,
    referenceText,
    input.speedMode,
  );
  const chatMessages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...toChatMessages(history),
  ];

  let run: WorkspaceRun | null = null;
  try {
    run = await createRun({
      conversationId: conversation.id,
      mode: runModeDb,
      condition: experimentCondition,
      model,
      agentCount: isMulti ? 6 : 1,
    });
  } catch (error) {
    console.error('workspace chat: run failed', error);
    return jsonError(500, 'INTERNAL_ERROR', '実行を開始できませんでした');
  }
  if (!run) {
    return jsonError(500, 'INTERNAL_ERROR', '実行を開始できませんでした');
  }

  const conversationId = conversation.id;
  const runId = run.id;
  const encoder = new TextEncoder();
  let clientAborted = false;
  let streamClosed = false;
  const upstream = new AbortController();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (streamClosed || clientAborted) return;
        try {
          controller.enqueue(encoder.encode(encodeSseEvent(event, data)));
        } catch {
          streamClosed = true;
        }
      };

      const onAbort = () => {
        clientAborted = true;
        streamClosed = true;
        upstream.abort();
      };
      if (request.signal.aborted) {
        onAbort();
      } else {
        request.signal.addEventListener('abort', onAbort, { once: true });
      }

      send('run', {
        runId,
        mode: runModeDb,
        agentCount: isMulti ? 6 : 1,
        model,
        useRag,
        searchMode,
        sourceCount: sources.length,
      });

      if (isMulti) {
        let results: WorkspaceAgentRunResult[] = [];
        let usage = { promptTokens: 0, completionTokens: 0 };
        let finalResult: WorkspaceAgentRunResult | null = null;
        let multiFailure: { code: string; message: string } | null = null;
        let multiAborted = false;
        let savedCitations: SavedCitations | null = null;

        try {
          const outcome = await runWorkspaceAgents({
            context,
            question: input.message,
            history,
            sources,
            references: referenceText,
            speedMode: input.speedMode,
            signal: upstream.signal,
            onEvent: (event) => {
              if (event.type === 'agent') {
                send('agent', {
                  expertId: event.expertId,
                  ordinal: event.ordinal,
                  status: event.status,
                });
              } else if (event.type === 'agent_end') {
                send('agent_end', {
                  expertId: event.expertId,
                  tokensIn: event.tokensIn,
                  tokensOut: event.tokensOut,
                  latencyMs: event.latencyMs,
                });
              } else if (event.type === 'reasoning') {
                send('reasoning', {
                  expertId: event.expertId,
                  text: event.text,
                });
              } else {
                send('delta', {
                  expertId: event.expertId,
                  text: event.text,
                });
              }
            },
          });
          results = outcome.results;
          usage = outcome.usage;
          finalResult = outcome.final;
        } catch (error) {
          if (error instanceof OrchestratorError) {
            results = error.results;
            usage = error.usage;
            if (error.code === 'ABORTED' || clientAborted) {
              multiAborted = true;
            } else {
              multiFailure = {
                code: 'ALL_AGENTS_FAILED',
                message: error.message,
              };
            }
          } else if (clientAborted || upstream.signal.aborted) {
            multiAborted = true;
          } else {
            multiFailure = toChatError(error);
          }
        }

        const latencyMs = Date.now() - startedAt;
        const status: 'done' | 'aborted' | 'error' = multiAborted
          ? 'aborted'
          : multiFailure
            ? 'error'
            : 'done';
        let messageId: string | null = null;

        try {
          for (const result of results) {
            await createRunStep({
              runId,
              expertId: result.agentId,
              ordinal: result.ordinal,
              status: result.status,
              content: result.content,
              tokensIn: result.tokensIn,
              tokensOut: result.tokensOut,
              latencyMs: result.latencyMs,
              error: result.error,
            });
          }

          const finalSource =
            finalResult ??
            results.find(
              (result) =>
                result.agentId === 'pm_final' &&
                result.content.trim().length > 0,
            ) ??
            null;

          if (finalSource && finalSource.content.trim().length > 0) {
            const assistant = await createMessage({
              conversationId,
              role: 'assistant',
              expertId: finalSource.agentId,
              content: finalSource.content,
              reasoning: finalSource.reasoning || null,
              tokensIn: usage.promptTokens,
              tokensOut: usage.completionTokens,
              latencyMs,
            });
            messageId = assistant.id;
            if (useRag) {
              savedCitations = await saveAnswerCitations(
                assistant.id,
                finalSource.content,
                sources,
              );
            }
          }

          await finishRun(runId, {
            status,
            messageId,
            tokensIn: usage.promptTokens,
            tokensOut: usage.completionTokens,
            latencyMs,
            costUsd: null,
            error: multiFailure?.message ?? null,
          });
        } catch (error) {
          console.error('workspace chat: multi save failed', error);
          if (!multiFailure) {
            multiFailure = {
              code: 'INTERNAL_ERROR',
              message: '回答の保存に失敗しました',
            };
          }
          await finishRun(runId, {
            status: 'error',
            messageId,
            tokensIn: usage.promptTokens,
            tokensOut: usage.completionTokens,
            latencyMs,
            error: multiFailure.message,
          }).catch(() => {});
        }

        request.signal.removeEventListener('abort', onAbort);

        if (clientAborted) {
          try {
            controller.close();
          } catch {
            // クライアント切断済み
          }
          return;
        }

        if (multiFailure || !messageId) {
          send(
            'error',
            multiFailure ?? {
              code: 'INTERNAL_ERROR',
              message: '回答の保存に失敗しました',
            },
          );
        } else {
          if (savedCitations) {
            send('citations', {
              citations: savedCitations.citations,
              coverage: savedCitations.coverage,
              searchMode,
              sourceCount: sources.length,
            });
          }
          send('done', {
            runId,
            messageId,
            usage: { ...usage, latencyMs },
            costUsd: null,
            coverage: savedCitations?.coverage ?? null,
          });
        }

        try {
          controller.close();
        } catch {
          // クライアント切断済み
        }
        return;
      }

      let content = '';
      let reasoning = '';
      let usage = { promptTokens: 0, completionTokens: 0 };
      let failure: { code: string; message: string } | null = null;

      try {
        for await (const chunk of streamChatCompletion(chatMessages, {
          thinking: true,
          reasoningEffort: 'high',
          maxTokens: 4096,
          signal: upstream.signal,
        })) {
          if (clientAborted) break;
          if (chunk.reasoning) {
            reasoning += chunk.reasoning;
            send('reasoning', {
              expertId: forcedExpertId,
              text: chunk.reasoning,
            });
          }
          if (chunk.delta) {
            content += chunk.delta;
            send('delta', {
              expertId: forcedExpertId,
              text: chunk.delta,
            });
          }
          if (chunk.usage) {
            usage = {
              promptTokens: chunk.usage.promptTokens,
              completionTokens: chunk.usage.completionTokens,
            };
          }
        }
      } catch (error) {
        if (!clientAborted) {
          failure = toChatError(error);
          console.error('workspace chat: stream failed', error);
        }
      } finally {
        request.signal.removeEventListener('abort', onAbort);
      }

      if (!clientAborted && !failure && content.trim().length === 0) {
        failure = {
          code: 'AI_BAD_RESPONSE',
          message: '回答が空でした。再試行してください。',
        };
      }

      const latencyMs = Date.now() - startedAt;
      const status: 'done' | 'aborted' | 'error' = clientAborted
        ? 'aborted'
        : failure
          ? 'error'
          : 'done';
      let messageId: string | null = null;
      let savedCitations: SavedCitations | null = null;

      try {
        if (content.length > 0 || reasoning.length > 0) {
          const assistant = await createMessage({
            conversationId,
            role: 'assistant',
            expertId: forcedExpertId,
            content,
            reasoning: reasoning || null,
            tokensIn: usage.promptTokens,
            tokensOut: usage.completionTokens,
            latencyMs,
          });
          messageId = assistant.id;
          if (useRag) {
            savedCitations = await saveAnswerCitations(
              assistant.id,
              content,
              sources,
            );
          }
        }

        await createRunStep({
          runId,
          expertId: forcedExpertId,
          ordinal: 1,
          status: status === 'done' ? 'done' : 'failed',
          content,
          tokensIn: usage.promptTokens,
          tokensOut: usage.completionTokens,
          latencyMs,
          error:
            status === 'aborted'
              ? 'aborted'
              : failure?.message ?? null,
        });

        await finishRun(runId, {
          status,
          messageId,
          tokensIn: usage.promptTokens,
          tokensOut: usage.completionTokens,
          latencyMs,
          costUsd: null,
          error: failure?.message ?? null,
        });
      } catch (error) {
        console.error('workspace chat: save failed', error);
        if (!failure) {
          failure = {
            code: 'INTERNAL_ERROR',
            message: '回答の保存に失敗しました',
          };
        }
        await finishRun(runId, {
          status: 'error',
          messageId,
          tokensIn: usage.promptTokens,
          tokensOut: usage.completionTokens,
          latencyMs,
          error: failure.message,
        }).catch(() => {});
      }

      if (clientAborted) {
        try {
          controller.close();
        } catch {
          // クライアント切断済み
        }
        return;
      }

      if (failure || !messageId) {
        send(
          'error',
          failure ?? {
            code: 'INTERNAL_ERROR',
            message: '回答の保存に失敗しました',
          },
        );
      } else {
        if (savedCitations) {
          send('citations', {
            citations: savedCitations.citations,
            coverage: savedCitations.coverage,
            searchMode,
            sourceCount: sources.length,
          });
        }
        send('done', {
          runId,
          messageId,
          usage: { ...usage, latencyMs },
          costUsd: null,
          coverage: savedCitations?.coverage ?? null,
        });
      }

      try {
        controller.close();
      } catch {
        // クライアント切断済み
      }
    },
    cancel() {
      clientAborted = true;
      streamClosed = true;
      upstream.abort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
