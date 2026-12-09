import { streamChatCompletion } from '../ai/deepseek';
import type { ChatMessage } from '../ai/types';
import {
  getWorkspaceAgent,
  type WorkspaceAgentId,
} from './agents';
import type { WorkspaceChatMessage } from './chat-types';
import type { RagSource } from './rag-types';
import {
  buildWorkspaceSystemPrompt,
  toChatMessages,
} from './prompts';
import type { WorkspaceContext } from './repository';

export const MULTI_AGENT_ORDER = [
  'planner',
  'architect',
  'engineer',
  'critic',
  'integrator',
] as const;

export type WorkspaceAgentRunStatus = 'done' | 'failed' | 'skipped';

export type WorkspaceAgentRunResult = {
  agentId: WorkspaceAgentId;
  ordinal: number;
  status: WorkspaceAgentRunStatus;
  content: string;
  reasoning: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  error: string | null;
};

export type OrchestratorUsage = {
  promptTokens: number;
  completionTokens: number;
};

export type OrchestratorEvent =
  | {
      type: 'agent';
      expertId: WorkspaceAgentId;
      ordinal: number;
      status: 'start' | 'done' | 'failed' | 'skipped';
    }
  | {
      type: 'agent_end';
      expertId: WorkspaceAgentId;
      tokensIn: number;
      tokensOut: number;
      latencyMs: number;
    }
  | {
      type: 'reasoning';
      expertId: WorkspaceAgentId;
      text: string;
    }
  | {
      type: 'delta';
      expertId: WorkspaceAgentId;
      text: string;
    };

export type OrchestratorResult = {
  results: WorkspaceAgentRunResult[];
  final: WorkspaceAgentRunResult;
  usage: OrchestratorUsage;
};

export type OrchestratorErrorCode = 'ALL_AGENTS_FAILED' | 'ABORTED';

export class OrchestratorError extends Error {
  readonly code: OrchestratorErrorCode;
  readonly results: WorkspaceAgentRunResult[];
  readonly usage: OrchestratorUsage;

  constructor(
    code: OrchestratorErrorCode,
    message: string,
    results: WorkspaceAgentRunResult[],
    usage: OrchestratorUsage,
  ) {
    super(message);
    this.name = 'OrchestratorError';
    this.code = code;
    this.results = results;
    this.usage = usage;
  }
}

export type RunWorkspaceAgentsInput = {
  context: WorkspaceContext;
  question: string;
  history: WorkspaceChatMessage[];
  sources?: readonly RagSource[];
  references?: string;
  signal?: AbortSignal;
  onEvent?: (event: OrchestratorEvent) => void;
};

const PRIOR_AGENTS: Record<
  WorkspaceAgentId,
  readonly WorkspaceAgentId[]
> = {
  general: [],
  planner: [],
  architect: ['planner'],
  engineer: ['planner', 'architect'],
  critic: ['planner', 'architect', 'engineer'],
  integrator: ['planner', 'architect', 'engineer', 'critic'],
};

const STAGE_INSTRUCTION: Record<WorkspaceAgentId, string> = {
  general:
    '汎用 AI として、ペルソナを付けずに簡潔に回答してください。',
  planner:
    '企画として、目的・利用者・価値・スコープ・成功条件・未確定事項を整理してください。前段の出力はありません。',
  architect:
    '企画の出力を踏まえ、構成・データ・API・非機能・代替案・リスクを設計してください。',
  engineer:
    '企画と設計の出力を踏まえ、変更点・実装順序・テスト・落とし穴を具体的な手順にしてください。',
  critic:
    '企画・設計・実装の3出力を検証してください。重大な指摘、中程度の指摘、問題なしと判断した点の順にまとめてください。失敗した段があれば、その旨も指摘に含めてください。',
  integrator:
    '企画・設計・実装・検証の4出力を1つの答えに統合してください。次の形式で1,200字以内にまとめてください。\n### 結論\n### 根拠\n### 対立と判断\n### 次にやること\n### 残るリスク\n失敗した専門 AI がある場合は、その段が失敗したことと、統合で補った内容を明記してください。',
};

/**
 * 文境界を優先して maxLength 以内に切り詰める。
 * 返り値は常に maxLength 以下になる。
 */
export function truncateAtSentence(
  text: string,
  maxLength = 1200,
): string {
  if (text.length <= maxLength) return text;
  if (maxLength <= 1) return text.slice(0, maxLength);

  const head = text.slice(0, maxLength - 1);
  const marks = ['。', '！', '？', '!', '?', '\n'];
  let boundary = -1;
  for (const mark of marks) {
    const index = head.lastIndexOf(mark);
    if (index > boundary) boundary = index;
  }

  if (boundary >= Math.floor(maxLength * 0.6)) {
    return `${head.slice(0, boundary + 1)}…`;
  }
  return `${head}…`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return '不明なエラー';
}

function formatPriorResults(
  results: WorkspaceAgentRunResult[],
  priorIds: readonly WorkspaceAgentId[],
): string {
  const byId = new Map(results.map((result) => [result.agentId, result]));
  return priorIds
    .map((agentId) => {
      const agent = getWorkspaceAgent(agentId);
      const result = byId.get(agentId);
      if (!result) {
        return `### ${agent.name}\n（前段の出力はありません）`;
      }
      if (result.status === 'failed') {
        return `### ${agent.name}（失敗）\nこの段は失敗しました。${result.error ?? ''}`;
      }
      if (result.status === 'skipped') {
        return `### ${agent.name}（スキップ）\nこの段は実行されていません。`;
      }
      const content =
        truncateAtSentence(result.content.trim()) || '（出力なし）';
      return `### ${agent.name}\n${content}`;
    })
    .join('\n\n');
}

function buildStageMessages(
  context: WorkspaceContext,
  agentId: WorkspaceAgentId,
  question: string,
  history: WorkspaceChatMessage[],
  results: WorkspaceAgentRunResult[],
  sources: readonly RagSource[],
  referenceText: string,
): ChatMessage[] {
  const agent = getWorkspaceAgent(agentId);
  const priorIds = PRIOR_AGENTS[agentId];
  const priorText =
    priorIds.length > 0
      ? formatPriorResults(results, priorIds)
      : '（前段の出力はありません）';

  const userContent = [
    '# 質問',
    question,
    '# 前段の出力（各1,200字まで）',
    priorText,
    '# 実行上の指示',
    STAGE_INSTRUCTION[agentId],
  ].join('\n\n');

  const last = history[history.length - 1];
  const previousHistory =
    last?.role === 'user' && last.content === question
      ? history.slice(0, -1)
      : history;
  const historyMessages = toChatMessages(previousHistory.slice(-4));

  return [
    {
      role: 'system',
      content: buildWorkspaceSystemPrompt(context, agent, sources, referenceText),
    },
    ...historyMessages,
    { role: 'user', content: userContent },
  ];
}

export async function runWorkspaceAgents({
  context,
  question,
  history,
  sources = [],
  references = '',
  signal,
  onEvent,
}: RunWorkspaceAgentsInput): Promise<OrchestratorResult> {
  const results: WorkspaceAgentRunResult[] = [];
  const usage: OrchestratorUsage = {
    promptTokens: 0,
    completionTokens: 0,
  };

  for (let index = 0; index < MULTI_AGENT_ORDER.length; index += 1) {
    const agentId = MULTI_AGENT_ORDER[index];
    const ordinal = index + 1;

    if (signal?.aborted) {
      addSkippedResults(
        results,
        MULTI_AGENT_ORDER.slice(index),
        ordinal,
        onEvent,
      );
      throw new OrchestratorError(
        'ABORTED',
        'マルチエージェント実行を中断しました',
        results,
        usage,
      );
    }

    onEvent?.({ type: 'agent', expertId: agentId, ordinal, status: 'start' });
    const startedAt = Date.now();
    let content = '';
    let reasoning = '';
    let tokensIn = 0;
    let tokensOut = 0;
    let status: WorkspaceAgentRunStatus = 'failed';
    let error: string | null = null;
    let aborted = false;

    try {
      const messages = buildStageMessages(
        context,
        agentId,
        question,
        history,
        results,
        sources,
        references,
      );
      for await (const chunk of streamChatCompletion(messages, {
        thinking: true,
        reasoningEffort: 'high',
        maxTokens: agentId === 'integrator' ? 4096 : 2048,
        signal,
      })) {
        if (signal?.aborted) {
          aborted = true;
          break;
        }
        if (chunk.reasoning) {
          reasoning += chunk.reasoning;
          onEvent?.({
            type: 'reasoning',
            expertId: agentId,
            text: chunk.reasoning,
          });
        }
        if (chunk.delta) {
          content += chunk.delta;
          onEvent?.({ type: 'delta', expertId: agentId, text: chunk.delta });
        }
        if (chunk.usage) {
          tokensIn += chunk.usage.promptTokens;
          tokensOut += chunk.usage.completionTokens;
        }
      }

      if (!aborted) {
        if (content.trim().length > 0) {
          status = 'done';
        } else {
          error = '回答が空でした';
        }
      }
    } catch (caught) {
      status = 'failed';
      if (signal?.aborted) {
        aborted = true;
        error = '中断しました';
      } else {
        error = errorMessage(caught);
      }
    }

    const latencyMs = Date.now() - startedAt;
    const result: WorkspaceAgentRunResult = {
      agentId,
      ordinal,
      status,
      content,
      reasoning,
      tokensIn,
      tokensOut,
      latencyMs,
      error,
    };
    results.push(result);
    usage.promptTokens += tokensIn;
    usage.completionTokens += tokensOut;

    onEvent?.({
      type: 'agent',
      expertId: agentId,
      ordinal,
      status: status === 'done' ? 'done' : 'failed',
    });
    onEvent?.({
      type: 'agent_end',
      expertId: agentId,
      tokensIn,
      tokensOut,
      latencyMs,
    });

    if (aborted) {
      addSkippedResults(
        results,
        MULTI_AGENT_ORDER.slice(index + 1),
        ordinal + 1,
        onEvent,
      );
      throw new OrchestratorError(
        'ABORTED',
        'マルチエージェント実行を中断しました',
        results,
        usage,
      );
    }
  }

  const integrator = results.find(
    (result) => result.agentId === 'integrator',
  );
  if (!integrator) {
    throw new OrchestratorError(
      'ALL_AGENTS_FAILED',
      'すべての専門 AI が失敗しました',
      results,
      usage,
    );
  }

  if (integrator.status === 'done' && integrator.content.trim().length > 0) {
    return { results, final: integrator, usage };
  }

  const successfulPrior = results.filter(
    (result) =>
      result.agentId !== 'integrator' &&
      result.status === 'done' &&
      result.content.trim().length > 0,
  );

  if (successfulPrior.length > 0) {
    const fallbackContent = successfulPrior
      .map(
        (result) =>
          `### ${getWorkspaceAgent(result.agentId).name} AI\n${truncateAtSentence(result.content.trim())}`,
      )
      .join('\n\n');
    const final: WorkspaceAgentRunResult = {
      ...integrator,
      content: fallbackContent,
      error: '統合 AI が失敗したため、完了した出力を結合しました',
    };
    return { results, final, usage };
  }

  throw new OrchestratorError(
    'ALL_AGENTS_FAILED',
    'すべての専門 AI が失敗しました',
    results,
    usage,
  );
}

function addSkippedResults(
  results: WorkspaceAgentRunResult[],
  agentIds: readonly WorkspaceAgentId[],
  startOrdinal: number,
  onEvent?: (event: OrchestratorEvent) => void,
): void {
  agentIds.forEach((agentId, index) => {
    const ordinal = startOrdinal + index;
    results.push({
      agentId,
      ordinal,
      status: 'skipped',
      content: '',
      reasoning: '',
      tokensIn: 0,
      tokensOut: 0,
      latencyMs: 0,
      error: '中断のためスキップしました',
    });
    onEvent?.({ type: 'agent', expertId: agentId, ordinal, status: 'skipped' });
  });
}
