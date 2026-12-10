import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';
import type { WorkspaceConversation } from './chat-types';
import {
  assignSessions,
  type ExperimentCondition,
  type ExperimentTaskNo,
} from './experiment-conditions';

export type ExperimentSessionStatus =
  | 'pending'
  | 'active'
  | 'completed'
  | 'aborted';

export type ExperimentParticipant = {
  id: string;
  code: string;
  orderIndex: number;
  createdAt: string;
};

export type ExperimentSession = {
  id: string;
  participantId: string;
  condition: ExperimentCondition;
  taskNo: ExperimentTaskNo;
  position: number;
  status: ExperimentSessionStatus;
  startedAt: string | null;
  endedAt: string | null;
};

export type ExperimentSessionWithMeta = ExperimentSession & {
  questionCount: number;
  conversationId: string | null;
};

export type ExperimentParticipantDetail = {
  participant: ExperimentParticipant;
  sessions: ExperimentSessionWithMeta[];
  nextSession: ExperimentSessionWithMeta | null;
  sus: { score: number; answers: number[] } | null;
};

export type ExperimentEventRecord = {
  eventUid: string;
  type: string;
  step: string;
  payload: Record<string, string | number | boolean>;
  occurredAt: string;
  clientTs: string | null;
};

export class ParticipantExistsError extends Error {
  constructor() {
    super('同じ参加者コードが存在します');
    this.name = 'ParticipantExistsError';
  }
}

type ParticipantRow = QueryResultRow & {
  id: string;
  code: string;
  order_index: number;
  created_at: Date | string;
};

type SessionRow = QueryResultRow & {
  id: string;
  participant_id: string;
  condition: ExperimentCondition;
  task_no: ExperimentTaskNo;
  position: number;
  status: ExperimentSessionStatus;
  started_at: Date | string | null;
  ended_at: Date | string | null;
};

type SessionMetaRow = SessionRow & {
  question_count: number;
  conversation_id: string | null;
};

type ConversationRow = QueryResultRow & {
  id: string;
  project_id: string;
  title: string;
  condition: string | null;
  experiment_session_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function toParticipant(row: ParticipantRow): ExperimentParticipant {
  return {
    id: row.id,
    code: row.code,
    orderIndex: row.order_index,
    createdAt: toIso(row.created_at),
  };
}

function toSession(row: SessionRow): ExperimentSession {
  return {
    id: row.id,
    participantId: row.participant_id,
    condition: row.condition,
    taskNo: row.task_no,
    position: row.position,
    status: row.status,
    startedAt: toIsoOrNull(row.started_at),
    endedAt: toIsoOrNull(row.ended_at),
  };
}

function toSessionMeta(row: SessionMetaRow): ExperimentSessionWithMeta {
  return {
    ...toSession(row),
    questionCount: row.question_count,
    conversationId: row.conversation_id,
  };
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

export async function createParticipant(codeInput?: string): Promise<{
  participant: ExperimentParticipant;
  sessions: ExperimentSession[];
}> {
  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(1200, 13)');
    const existing = await client.query<ParticipantRow>(
      `SELECT id, code, order_index, created_at
         FROM ws_participants
        ORDER BY created_at, id`,
    );
    const code =
      codeInput?.trim().toUpperCase() ??
      nextParticipantCode(existing.rows.map((row) => row.code));
    if (existing.rows.some((row) => row.code === code)) {
      throw new ParticipantExistsError();
    }
    const orderIndex = existing.rows.length % 4;
    const participantResult = await client.query<ParticipantRow>(
      `INSERT INTO ws_participants (code, order_index)
       VALUES ($1, $2)
       RETURNING id, code, order_index, created_at`,
      [code, orderIndex],
    );
    const participantRow = participantResult.rows[0];
    if (!participantRow) throw new Error('参加者の作成に失敗しました');

    const sessions: ExperimentSession[] = [];
    for (const assignment of assignSessions(orderIndex)) {
      const sessionResult = await client.query<SessionRow>(
        `INSERT INTO ws_experiment_sessions
           (participant_id, condition, task_no, position)
         VALUES ($1, $2, $3, $4)
         RETURNING id, participant_id, condition, task_no, position,
                   status, started_at, ended_at`,
        [
          participantRow.id,
          assignment.condition,
          assignment.taskNo,
          assignment.position,
        ],
      );
      const row = sessionResult.rows[0];
      if (!row) throw new Error('セッションの作成に失敗しました');
      sessions.push(toSession(row));
    }

    return { participant: toParticipant(participantRow), sessions };
  });
}

export async function getParticipantById(
  participantId: string,
): Promise<ExperimentParticipant | null> {
  const result = await query<ParticipantRow>(
    `SELECT id, code, order_index, created_at
       FROM ws_participants
      WHERE id = $1`,
    [participantId],
  );
  const row = result.rows[0];
  return row ? toParticipant(row) : null;
}

export async function getParticipantByCode(
  code: string,
): Promise<ExperimentParticipantDetail | null> {
  const participantResult = await query<ParticipantRow>(
    `SELECT id, code, order_index, created_at
       FROM ws_participants
      WHERE code = $1`,
    [code],
  );
  const participantRow = participantResult.rows[0];
  if (!participantRow) return null;

  const sessionResult = await query<SessionMetaRow>(
    `SELECT s.id, s.participant_id, s.condition, s.task_no, s.position,
            s.status, s.started_at, s.ended_at,
            (SELECT count(*)::int FROM ws_experiment_events e
              WHERE e.session_id = s.id AND e.type = 'question_submitted')
              AS question_count,
            (SELECT c.id FROM ws_conversations c
              WHERE c.experiment_session_id = s.id
              ORDER BY c.created_at, c.id LIMIT 1) AS conversation_id
       FROM ws_experiment_sessions s
      WHERE s.participant_id = $1
      ORDER BY s.position`,
    [participantRow.id],
  );
  const sessions = sessionResult.rows.map(toSessionMeta);
  const nextSession =
    sessions.find((session) => session.status === 'active') ??
    sessions.find((session) => session.status === 'pending') ??
    null;

  const susResult = await query<{ score: string | number; answers: number[] }>(
    `SELECT score, answers
       FROM ws_sus_responses
      WHERE participant_id = $1`,
    [participantRow.id],
  );
  const susRow = susResult.rows[0];

  return {
    participant: toParticipant(participantRow),
    sessions,
    nextSession,
    sus: susRow
      ? { score: Number(susRow.score), answers: susRow.answers }
      : null,
  };
}

export async function getExperimentSession(
  sessionId: string,
): Promise<ExperimentSession | null> {
  const result = await query<SessionRow>(
    `SELECT id, participant_id, condition, task_no, position,
            status, started_at, ended_at
       FROM ws_experiment_sessions
      WHERE id = $1`,
    [sessionId],
  );
  const row = result.rows[0];
  return row ? toSession(row) : null;
}

export async function getNextSessionIdForParticipant(
  participantId: string,
): Promise<string | null> {
  const result = await query<{ id: string }>(
    `SELECT id
       FROM ws_experiment_sessions
      WHERE participant_id = $1
        AND status IN ('pending', 'active')
      ORDER BY position
      LIMIT 1`,
    [participantId],
  );
  return result.rows[0]?.id ?? null;
}

export async function startExperimentSession(
  sessionId: string,
): Promise<ExperimentSession | null> {
  const result = await query<SessionRow>(
    `UPDATE ws_experiment_sessions
        SET status = CASE WHEN status = 'pending' THEN 'active' ELSE status END,
            started_at = COALESCE(started_at, now())
      WHERE id = $1 AND status IN ('pending', 'active')
      RETURNING id, participant_id, condition, task_no, position,
                status, started_at, ended_at`,
    [sessionId],
  );
  const row = result.rows[0];
  return row ? toSession(row) : null;
}

export async function completeExperimentSession(
  sessionId: string,
  reason: 'done' | 'timeout' | 'aborted',
): Promise<ExperimentSession | null> {
  const result = await query<SessionRow>(
    `UPDATE ws_experiment_sessions
        SET status = $2,
            ended_at = COALESCE(ended_at, now())
      WHERE id = $1
      RETURNING id, participant_id, condition, task_no, position,
                status, started_at, ended_at`,
    [sessionId, reason === 'aborted' ? 'aborted' : 'completed'],
  );
  const row = result.rows[0];
  return row ? toSession(row) : null;
}

export async function getOrCreateExperimentConversation(
  projectId: string,
  sessionId: string,
  condition: ExperimentCondition,
): Promise<WorkspaceConversation> {
  const existing = await query<ConversationRow>(
    `SELECT id, project_id, title, condition, experiment_session_id,
            created_at, updated_at
       FROM ws_conversations
      WHERE experiment_session_id = $1
      ORDER BY created_at, id
      LIMIT 1`,
    [sessionId],
  );
  const existingRow = existing.rows[0];
  if (existingRow) return toConversation(existingRow);

  const created = await query<ConversationRow>(
    `INSERT INTO ws_conversations
       (project_id, title, condition, experiment_session_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id, project_id, title, condition, experiment_session_id,
               created_at, updated_at`,
    [projectId, `実験 条件${condition}`, condition, sessionId],
  );
  const row = created.rows[0];
  if (!row) throw new Error('実験用の会話作成に失敗しました');
  return toConversation(row);
}

export async function purgeExperimentConversations(
  sessionId: string,
): Promise<number> {
  const result = await query(
    `DELETE FROM ws_conversations
      WHERE experiment_session_id = $1`,
    [sessionId],
  );
  return result.rowCount ?? 0;
}

export function nextParticipantCode(codes: readonly string[]): string {
  let max = 0;
  for (const code of codes) {
    const match = /^P(\d+)$/.exec(code);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isInteger(value) && value > max) max = value;
  }
  return `P${String(max + 1).padStart(2, '0')}`;
}

export async function createExperimentEvents(
  sessionId: string,
  events: readonly ExperimentEventRecord[],
): Promise<{ accepted: number; duplicated: number }> {
  let accepted = 0;
  await withTransaction(async (client) => {
    for (const event of events) {
      const result = await client.query(
        `INSERT INTO ws_experiment_events
           (event_uid, session_id, type, step, payload, occurred_at, client_ts)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz, $7::timestamptz)
         ON CONFLICT (event_uid) DO NOTHING`,
        [
          event.eventUid,
          sessionId,
          event.type,
          event.step,
          JSON.stringify(event.payload),
          event.occurredAt,
          event.clientTs,
        ],
      );
      accepted += result.rowCount ?? 0;
    }

    if (events.some((event) => event.type === 'task_start')) {
      await client.query(
        `UPDATE ws_experiment_sessions
            SET status = CASE WHEN status = 'pending' THEN 'active' ELSE status END,
                started_at = COALESCE(started_at, now())
          WHERE id = $1 AND status IN ('pending', 'active')`,
        [sessionId],
      );
    }
    if (events.some((event) => event.type === 'task_end')) {
      await client.query(
        `UPDATE ws_experiment_sessions
            SET status = 'completed',
                ended_at = COALESCE(ended_at, now())
          WHERE id = $1 AND status IN ('pending', 'active')`,
        [sessionId],
      );
    }
    if (events.some((event) => event.type === 'session_aborted')) {
      await client.query(
        `UPDATE ws_experiment_sessions
            SET status = 'aborted',
                ended_at = COALESCE(ended_at, now())
          WHERE id = $1 AND status != 'completed'`,
        [sessionId],
      );
    }
  });

  return { accepted, duplicated: events.length - accepted };
}

export async function saveSusResponse(
  participantId: string,
  answers: number[],
  score: number,
): Promise<void> {
  await query(
    `INSERT INTO ws_sus_responses (participant_id, answers, score)
     VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (participant_id) DO UPDATE
       SET answers = EXCLUDED.answers,
           score = EXCLUDED.score,
           created_at = now()`,
    [participantId, JSON.stringify(answers), score],
  );
}
