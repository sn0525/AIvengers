import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';
import type {
  WorkspaceChatAgent,
  WorkspaceChatAgentStatus,
  WorkspaceChatMessage,
  WorkspaceConversation,
  WorkspaceConversationExpert,
  WorkspaceMessage,
  WorkspaceMessageRole,
} from './chat-types';
import type {
  WorkspaceCitation,
  WorkspaceCoverage,
} from './rag-types';
import { citationCoverage } from './rag-core';

export type {
  ChatUsage,
  WorkspaceChatMessage,
  WorkspaceConversation,
  WorkspaceConversationExpert,
  WorkspaceMessage,
} from './chat-types';

export type WorkspaceRunMode = 'single' | 'expert' | 'rag' | 'multi';
export type WorkspaceRunStatus = 'running' | 'done' | 'aborted' | 'error';
export type WorkspaceRunStepStatus =
  | 'pending'
  | 'running'
  | 'done'
  | 'failed'
  | 'skipped';

export type WorkspaceRun = {
  id: string;
  conversationId: string;
  messageId: string | null;
  mode: WorkspaceRunMode;
  condition: string | null;
  model: string;
  status: WorkspaceRunStatus;
  agentCount: number;
  tokensIn: number | null;
  tokensOut: number | null;
  costUsd: number | null;
  latencyMs: number | null;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type WorkspaceRunStep = {
  id: string;
  runId: string;
  expertId: string;
  ordinal: number;
  status: WorkspaceRunStepStatus;
  content: string;
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number | null;
  error: string | null;
};

type ConversationRow = QueryResultRow & {
  id: string;
  project_id: string;
  title: string;
  condition: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

type MessageRow = QueryResultRow & {
  id: string;
  conversation_id: string;
  role: WorkspaceMessageRole;
  expert_id: string | null;
  content: string;
  reasoning: string | null;
  tokens_in: number;
  tokens_out: number;
  latency_ms: number | null;
  created_at: Date | string;
};

type RunRow = QueryResultRow & {
  id: string;
  conversation_id: string;
  message_id: string | null;
  mode: WorkspaceRunMode;
  condition: string | null;
  model: string;
  status: WorkspaceRunStatus;
  agent_count: number;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: string | number | null;
  latency_ms: number | null;
  error: string | null;
  created_at: Date | string;
  completed_at: Date | string | null;
};

type RunStepRow = QueryResultRow & {
  id: string;
  run_id: string;
  expert_id: string;
  ordinal: number;
  status: WorkspaceRunStepStatus;
  content: string;
  tokens_in: number | null;
  tokens_out: number | null;
  latency_ms: number | null;
  error: string | null;
};

const DEFAULT_CONVERSATION_TITLE = '新しい会話';

type MessageRunStepRow = QueryResultRow & {
  message_id: string;
  mode: WorkspaceRunMode;
  expert_id: string;
  ordinal: number;
  status: WorkspaceRunStepStatus;
  content: string;
  tokens_in: number | null;
  tokens_out: number | null;
  latency_ms: number | null;
};

type CitationRow = QueryResultRow & {
  id: string;
  message_id: string;
  marker: number;
  rank: number;
  score: number;
  quote: string;
  chunk_id: string | null;
  document_id: string | null;
  title: string | null;
  heading: string | null;
};

function toChatAgentStatus(
  status: WorkspaceRunStepStatus,
): WorkspaceChatAgentStatus {
  switch (status) {
    case 'running':
    case 'done':
    case 'failed':
    case 'skipped':
      return status;
    default:
      return 'waiting';
  }
}

/**
 * assistant メッセージに紐づく run / run_steps を読み、リロード時の
 * 5 体の実行帯・議論ログを復元する。
 */
async function loadMessageRuns(
  messageIds: string[],
): Promise<
  Map<string, { mode: 'single' | 'multi'; agents: WorkspaceChatAgent[] }>
> {
  const resultMap = new Map<
    string,
    { mode: 'single' | 'multi'; agents: WorkspaceChatAgent[] }
  >();
  if (messageIds.length === 0) return resultMap;

  const result = await query<MessageRunStepRow>(
    `SELECT r.message_id, r.mode, s.expert_id, s.ordinal, s.status,
            s.content, s.tokens_in, s.tokens_out, s.latency_ms
       FROM ws_runs r
       JOIN ws_run_steps s ON s.run_id = r.id
      WHERE r.message_id = ANY($1::uuid[])
      ORDER BY r.created_at, s.ordinal`,
    [messageIds],
  );

  for (const row of result.rows) {
    let entry = resultMap.get(row.message_id);
    if (!entry) {
      entry = {
        mode: row.mode === 'multi' ? 'multi' : 'single',
        agents: [],
      };
      resultMap.set(row.message_id, entry);
    }
    entry.agents.push({
      expertId: row.expert_id,
      ordinal: row.ordinal,
      status: toChatAgentStatus(row.status),
      content: row.content,
      reasoning: '',
      tokensIn: row.tokens_in ?? 0,
      tokensOut: row.tokens_out ?? 0,
      latencyMs: row.latency_ms,
    });
  }

  return resultMap;
}

function toCitation(row: CitationRow): WorkspaceCitation {
  return {
    id: row.id,
    marker: row.marker,
    chunkId: row.chunk_id,
    documentId: row.document_id,
    documentTitle: row.title ?? '削除された資料',
    heading: row.heading ?? '',
    quote: row.quote,
    score: Number(row.score),
    rank: row.rank,
  };
}

async function loadMessageCitations(
  messageIds: string[],
): Promise<Map<string, WorkspaceCitation[]>> {
  const resultMap = new Map<string, WorkspaceCitation[]>();
  if (messageIds.length === 0) return resultMap;

  const result = await query<CitationRow>(
    `SELECT ci.id, ci.message_id, ci.marker, ci.rank, ci.score, ci.quote,
            ci.chunk_id, ch.document_id, ch.heading, d.title
       FROM ws_citations ci
       LEFT JOIN ws_chunks ch ON ch.id = ci.chunk_id
       LEFT JOIN ws_documents d ON d.id = ch.document_id
      WHERE ci.message_id = ANY($1::uuid[])
      ORDER BY ci.marker`,
    [messageIds],
  );

  for (const row of result.rows) {
    const citations = resultMap.get(row.message_id) ?? [];
    citations.push(toCitation(row));
    resultMap.set(row.message_id, citations);
  }
  return resultMap;
}

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null) return null;
  return typeof value === 'number' ? value : Number(value);
}

function toConversation(row: ConversationRow): WorkspaceConversation {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    condition: row.condition,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function toMessage(row: MessageRow): WorkspaceMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    expertId: row.expert_id,
    content: row.content,
    reasoning: row.reasoning,
    tokensIn: row.tokens_in,
    tokensOut: row.tokens_out,
    latencyMs: row.latency_ms,
    createdAt: toIso(row.created_at),
  };
}

function toRun(row: RunRow): WorkspaceRun {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    messageId: row.message_id,
    mode: row.mode,
    condition: row.condition,
    model: row.model,
    status: row.status,
    agentCount: row.agent_count,
    tokensIn: row.tokens_in,
    tokensOut: row.tokens_out,
    costUsd: toNumberOrNull(row.cost_usd),
    latencyMs: row.latency_ms,
    error: row.error,
    createdAt: toIso(row.created_at),
    completedAt: toIsoOrNull(row.completed_at),
  };
}

function toRunStep(row: RunStepRow): WorkspaceRunStep {
  return {
    id: row.id,
    runId: row.run_id,
    expertId: row.expert_id,
    ordinal: row.ordinal,
    status: row.status,
    content: row.content,
    tokensIn: row.tokens_in,
    tokensOut: row.tokens_out,
    latencyMs: row.latency_ms,
    error: row.error,
  };
}

/**
 * 最新の会話を返す。無ければ新しい会話を作成する。
 * 同一プロジェクトで同時に呼ばれても重複しないよう、プロジェクト行をロックする。
 */
export async function getOrCreateConversation(
  projectId: string,
  expertKey: WorkspaceConversationExpert = 'team',
): Promise<WorkspaceConversation> {
  return withTransaction(async (client) => {
    const project = await client.query<{ id: string }>(
      `SELECT id FROM ws_projects WHERE id = $1 FOR UPDATE`,
      [projectId],
    );
    if (!project.rows[0]) {
      throw new Error('プロジェクトが見つかりません');
    }

    const existing = await client.query<ConversationRow>(
      `SELECT id, project_id, title, condition, created_at, updated_at
         FROM ws_conversations
        WHERE project_id = $1
          AND experiment_session_id IS NULL
          AND expert_key = $2
        ORDER BY updated_at DESC, id DESC
        LIMIT 1`,
      [projectId, expertKey],
    );
    const existingRow = existing.rows[0];
    if (existingRow) {
      return toConversation(existingRow);
    }

    const created = await client.query<ConversationRow>(
      `INSERT INTO ws_conversations (project_id, expert_key)
       VALUES ($1, $2)
       RETURNING id, project_id, title, condition, created_at, updated_at`,
      [projectId, expertKey],
    );
    const createdRow = created.rows[0];
    if (!createdRow) {
      throw new Error('会話の作成に失敗しました');
    }
    return toConversation(createdRow);
  });
}

export async function getConversation(
  conversationId: string,
  projectId: string,
): Promise<WorkspaceConversation | null> {
  const result = await query<ConversationRow>(
    `SELECT id, project_id, title, condition, created_at, updated_at
       FROM ws_conversations
      WHERE id = $1 AND project_id = $2`,
    [conversationId, projectId],
  );
  const row = result.rows[0];
  return row ? toConversation(row) : null;
}

export type ConversationReference = {
  expertKey: WorkspaceConversationExpert;
  messages: WorkspaceChatMessage[];
};

/**
 * 指定した専門 AI / チームの通常会話から、参照用の直近メッセージを返す。
 * 現在の会話と実験会話は除外する。
 */
export async function listConversationReferences(
  projectId: string,
  expertKeys: readonly WorkspaceConversationExpert[],
  excludeConversationId: string,
): Promise<ConversationReference[]> {
  if (expertKeys.length === 0) return [];

  const result = await query<{
    id: string;
    expert_key: WorkspaceConversationExpert;
  }>(
    `SELECT DISTINCT ON (expert_key) id, expert_key
       FROM ws_conversations
      WHERE project_id = $1
        AND experiment_session_id IS NULL
        AND expert_key = ANY($2::text[])
        AND id <> $3
      ORDER BY expert_key, updated_at DESC, id DESC`,
    [projectId, expertKeys, excludeConversationId],
  );

  const references: ConversationReference[] = [];
  for (const row of result.rows) {
    const messages = await listMessages(row.id);
    if (messages.length === 0) continue;
    references.push({
      expertKey: row.expert_key,
      messages: messages.slice(-6),
    });
  }
  return references;
}

export async function listConversations(
  projectId: string,
  expertKey: WorkspaceConversationExpert,
): Promise<WorkspaceConversation[]> {
  const result = await query<ConversationRow>(
    `SELECT id, project_id, title, condition, created_at, updated_at
       FROM ws_conversations
      WHERE project_id = $1
        AND expert_key = $2
        AND experiment_session_id IS NULL
      ORDER BY updated_at DESC, id DESC`,
    [projectId, expertKey],
  );
  return result.rows.map(toConversation);
}

export async function getConversationForExpert(
  conversationId: string,
  projectId: string,
  expertKey: WorkspaceConversationExpert,
): Promise<WorkspaceConversation | null> {
  const result = await query<ConversationRow>(
    `SELECT id, project_id, title, condition, created_at, updated_at
       FROM ws_conversations
      WHERE id = $1
        AND project_id = $2
        AND expert_key = $3
        AND experiment_session_id IS NULL`,
    [conversationId, projectId, expertKey],
  );
  const row = result.rows[0];
  return row ? toConversation(row) : null;
}

export async function updateConversationTitle(
  conversationId: string,
  projectId: string,
  title: string,
): Promise<WorkspaceConversation | null> {
  const result = await query<ConversationRow>(
    `UPDATE ws_conversations
        SET title = $3
      WHERE id = $1
        AND project_id = $2
        AND experiment_session_id IS NULL
      RETURNING id, project_id, title, condition, created_at, updated_at`,
    [conversationId, projectId, title],
  );
  const row = result.rows[0];
  return row ? toConversation(row) : null;
}

export async function deleteConversation(
  conversationId: string,
  projectId: string,
): Promise<boolean> {
  const result = await query(
    `DELETE FROM ws_conversations
      WHERE id = $1
        AND project_id = $2
        AND experiment_session_id IS NULL`,
    [conversationId, projectId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function createConversation(
  projectId: string,
  expertKey: WorkspaceConversationExpert,
): Promise<WorkspaceConversation> {
  const result = await query<ConversationRow>(
    `INSERT INTO ws_conversations (project_id, expert_key)
     VALUES ($1, $2)
     RETURNING id, project_id, title, condition, created_at, updated_at`,
    [projectId, expertKey],
  );
  const row = result.rows[0];
  if (!row) throw new Error('会話の作成に失敗しました');
  return toConversation(row);
}

/**
 * 会話のメッセージを、run / citation とあわせて返す。
 */
export async function listMessages(
  conversationId: string,
): Promise<WorkspaceChatMessage[]> {
  const result = await query<MessageRow>(
    `SELECT id, conversation_id, role, expert_id, content, reasoning,
            tokens_in, tokens_out, latency_ms, created_at
       FROM ws_messages
      WHERE conversation_id = $1
        AND role IN ('user', 'assistant')
      ORDER BY created_at, id`,
    [conversationId],
  );

  const assistantIds = result.rows
    .filter((row) => row.role === 'assistant')
    .map((row) => row.id);
  const runs = await loadMessageRuns(assistantIds);
  const citations = await loadMessageCitations(assistantIds);

  return result.rows.flatMap((row) => {
    if (row.role !== 'user' && row.role !== 'assistant') {
      return [];
    }
    const run = runs.get(row.id);
    const messageCitations = citations.get(row.id) ?? [];
    const coverage: WorkspaceCoverage | null =
      row.role === 'assistant' && messageCitations.length > 0
        ? citationCoverage(
            row.content,
            new Set(messageCitations.map((citation) => citation.marker)),
          )
        : null;
    return [
      {
        ...toMessage(row),
        role: row.role,
        ...(run ? { mode: run.mode, agents: run.agents } : {}),
        citations: messageCitations,
        coverage,
      },
    ];
  });
}

/**
 * 直近のユーザーメッセージを返す。再試行時に、同じ質問を二重保存しないために使う。
 */
export async function getLastUserMessage(
  conversationId: string,
): Promise<WorkspaceChatMessage | null> {
  const result = await query<MessageRow>(
    `SELECT id, conversation_id, role, expert_id, content, reasoning,
            tokens_in, tokens_out, latency_ms, created_at
       FROM ws_messages
      WHERE conversation_id = $1
        AND role = 'user'
      ORDER BY created_at DESC, id DESC
      LIMIT 1`,
    [conversationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { ...toMessage(row), role: 'user' };
}

export type CreateMessageInput = {
  conversationId: string;
  role: WorkspaceMessageRole;
  expertId?: string | null;
  content: string;
  reasoning?: string | null;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number | null;
  speedMode?: boolean;
};

export async function createMessage(
  input: CreateMessageInput,
): Promise<WorkspaceMessage> {
  const result = await query<MessageRow>(
    `INSERT INTO ws_messages
       (conversation_id, role, expert_id, content, reasoning,
        tokens_in, tokens_out, latency_ms, speed_mode)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, conversation_id, role, expert_id, content, reasoning,
               tokens_in, tokens_out, latency_ms, created_at`,
    [
      input.conversationId,
      input.role,
      input.expertId ?? null,
      input.content,
      input.reasoning ?? null,
      input.tokensIn ?? 0,
      input.tokensOut ?? 0,
      input.latencyMs ?? null,
      input.speedMode ?? false,
    ],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error('メッセージの保存に失敗しました');
  }
  await query(
    `UPDATE ws_conversations
        SET updated_at = now()
      WHERE id = $1`,
    [input.conversationId],
  );
  return toMessage(row);
}

export async function countSpeedUserMessages(
  projectId: string,
  expertKey: WorkspaceConversationExpert,
): Promise<number> {
  const result = await query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM ws_messages m
       JOIN ws_conversations c ON c.id = m.conversation_id
      WHERE c.project_id = $1
        AND c.expert_key = $2
        AND c.experiment_session_id IS NULL
        AND m.role = 'user'
        AND m.speed_mode = true`,
    [projectId, expertKey],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function countSpeedUserMessagesForConversation(
  conversationId: string,
): Promise<number> {
  const result = await query<{ count: string }>(
    `WITH target AS (
       SELECT project_id, expert_key
         FROM ws_conversations
        WHERE id = $1
     )
     SELECT count(*)::text AS count
       FROM ws_messages m
       JOIN ws_conversations c ON c.id = m.conversation_id
       CROSS JOIN target
      WHERE c.project_id = target.project_id
        AND c.expert_key = target.expert_key
        AND c.experiment_session_id IS NULL
        AND m.role = 'user'
        AND m.speed_mode = true`,
    [conversationId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function updateConversationTitleIfDefault(
  conversationId: string,
  title: string,
): Promise<void> {
  await query(
    `UPDATE ws_conversations
        SET title = $1
      WHERE id = $2 AND title = $3`,
    [title, conversationId, DEFAULT_CONVERSATION_TITLE],
  );
}

export type WorkspaceProjectMessage = {
  id: string;
  role: WorkspaceMessageRole;
  expertId: string | null;
  content: string;
  createdAt: string;
};

export async function getMessageForProject(
  messageId: string,
  projectId: string,
): Promise<WorkspaceProjectMessage | null> {
  const result = await query<MessageRow>(
    `SELECT m.id, m.conversation_id, m.role, m.expert_id, m.content,
            m.reasoning, m.tokens_in, m.tokens_out, m.latency_ms,
            m.created_at
       FROM ws_messages m
       JOIN ws_conversations c ON c.id = m.conversation_id
      WHERE m.id = $1 AND c.project_id = $2`,
    [messageId, projectId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const message = toMessage(row);
  return {
    id: message.id,
    role: message.role,
    expertId: message.expertId,
    content: message.content,
    createdAt: message.createdAt,
  };
}

export type CreateCitationInput = {
  chunkId: string | null;
  marker: number;
  rank: number;
  score: number;
  quote: string;
};

export async function createCitations(
  messageId: string,
  citations: readonly CreateCitationInput[],
): Promise<void> {
  if (citations.length === 0) return;
  await withTransaction(async (client) => {
    for (const citation of citations) {
      await client.query(
        `INSERT INTO ws_citations
           (message_id, chunk_id, marker, rank, score, quote)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          messageId,
          citation.chunkId,
          citation.marker,
          citation.rank,
          citation.score,
          citation.quote,
        ],
      );
    }
  });
}

export async function listCitationsForMessage(
  messageId: string,
): Promise<WorkspaceCitation[]> {
  const map = await loadMessageCitations([messageId]);
  return map.get(messageId) ?? [];
}

export type CreateRunInput = {
  conversationId: string;
  messageId?: string | null;
  mode: WorkspaceRunMode;
  condition?: string | null;
  model: string;
  agentCount?: number;
};

export async function createRun(input: CreateRunInput): Promise<WorkspaceRun> {
  const result = await query<RunRow>(
    `INSERT INTO ws_runs
       (conversation_id, message_id, mode, condition, model, status, agent_count)
     VALUES ($1, $2, $3, $4, $5, 'running', $6)
     RETURNING id, conversation_id, message_id, mode, condition, model,
               status, agent_count, tokens_in, tokens_out, cost_usd,
               latency_ms, error, created_at, completed_at`,
    [
      input.conversationId,
      input.messageId ?? null,
      input.mode,
      input.condition ?? null,
      input.model,
      input.agentCount ?? 1,
    ],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error('実行の作成に失敗しました');
  }
  return toRun(row);
}

export type FinishRunInput = {
  status: Exclude<WorkspaceRunStatus, 'running'>;
  messageId?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  costUsd?: number | null;
  latencyMs?: number | null;
  error?: string | null;
};

export async function finishRun(
  runId: string,
  input: FinishRunInput,
): Promise<void> {
  const result = await query(
    `UPDATE ws_runs
        SET status = $1,
            message_id = $2,
            tokens_in = $3,
            tokens_out = $4,
            cost_usd = $5,
            latency_ms = $6,
            error = $7,
            completed_at = now()
      WHERE id = $8`,
    [
      input.status,
      input.messageId ?? null,
      input.tokensIn ?? null,
      input.tokensOut ?? null,
      input.costUsd ?? null,
      input.latencyMs ?? null,
      input.error ?? null,
      runId,
    ],
  );
  if (result.rowCount === 0) {
    throw new Error('実行が見つかりません');
  }
}

export type CreateRunStepInput = {
  runId: string;
  expertId: string;
  ordinal: number;
  status: WorkspaceRunStepStatus;
  content: string;
  tokensIn?: number | null;
  tokensOut?: number | null;
  latencyMs?: number | null;
  error?: string | null;
};

export async function createRunStep(
  input: CreateRunStepInput,
): Promise<WorkspaceRunStep> {
  const result = await query<RunStepRow>(
    `INSERT INTO ws_run_steps
       (run_id, expert_id, ordinal, status, content,
        tokens_in, tokens_out, latency_ms, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, run_id, expert_id, ordinal, status, content,
               tokens_in, tokens_out, latency_ms, error`,
    [
      input.runId,
      input.expertId,
      input.ordinal,
      input.status,
      input.content,
      input.tokensIn ?? null,
      input.tokensOut ?? null,
      input.latencyMs ?? null,
      input.error ?? null,
    ],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error('実行ステップの保存に失敗しました');
  }
  return toRunStep(row);
}
