import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';
import {
  nextDecisionCode,
  type WorkspaceDecisionStatus,
} from './decisions';

export type WorkspaceDecisionRecord = {
  id: string;
  projectId: string;
  code: string;
  body: string;
  rationale: string;
  status: WorkspaceDecisionStatus;
  sourceMessageId: string | null;
  createdAt: string;
};

type DecisionRow = QueryResultRow & {
  id: string;
  project_id: string;
  code: string;
  body: string;
  rationale: string;
  status: WorkspaceDecisionStatus;
  source_message_id: string | null;
  created_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toDecision(row: DecisionRow): WorkspaceDecisionRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    code: row.code,
    body: row.body,
    rationale: row.rationale,
    status: row.status,
    sourceMessageId: row.source_message_id,
    createdAt: toIso(row.created_at),
  };
}

export async function listDecisions(
  projectId: string,
): Promise<WorkspaceDecisionRecord[]> {
  const result = await query<DecisionRow>(
    `SELECT id, project_id, code, body, rationale, status,
            source_message_id, created_at
       FROM ws_decisions
      WHERE project_id = $1
      ORDER BY created_at DESC, id`,
    [projectId],
  );
  return result.rows.map(toDecision);
}

export async function getNextDecisionCode(
  projectId: string,
): Promise<string> {
  const result = await query<{ code: string }>(
    `SELECT code FROM ws_decisions WHERE project_id = $1`,
    [projectId],
  );
  return nextDecisionCode(result.rows.map((row) => row.code));
}

export async function createDecision(input: {
  projectId: string;
  body: string;
  rationale: string;
  status: WorkspaceDecisionStatus;
  sourceMessageId?: string | null;
}): Promise<WorkspaceDecisionRecord> {
  return withTransaction(async (client) => {
    await client.query(
      `SELECT id FROM ws_projects WHERE id = $1 FOR UPDATE`,
      [input.projectId],
    );
    const codes = await client.query<{ code: string }>(
      `SELECT code FROM ws_decisions WHERE project_id = $1`,
      [input.projectId],
    );
    const code = nextDecisionCode(codes.rows.map((row) => row.code));
    const inserted = await client.query<DecisionRow>(
      `INSERT INTO ws_decisions
         (project_id, code, body, rationale, status, source_message_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, project_id, code, body, rationale, status,
                 source_message_id, created_at`,
      [
        input.projectId,
        code,
        input.body,
        input.rationale,
        input.status,
        input.sourceMessageId ?? null,
      ],
    );
    const row = inserted.rows[0];
    if (!row) throw new Error('決定事項の作成に失敗しました');
    return toDecision(row);
  });
}

export async function updateDecision(
  decisionId: string,
  projectId: string,
  input: {
    body?: string;
    rationale?: string;
    status?: WorkspaceDecisionStatus;
  },
): Promise<WorkspaceDecisionRecord | null> {
  const result = await query<DecisionRow>(
    `UPDATE ws_decisions
        SET body = COALESCE($3, body),
            rationale = COALESCE($4, rationale),
            status = COALESCE($5, status)
      WHERE id = $1 AND project_id = $2
      RETURNING id, project_id, code, body, rationale, status,
                source_message_id, created_at`,
    [
      decisionId,
      projectId,
      input.body ?? null,
      input.rationale ?? null,
      input.status ?? null,
    ],
  );
  const row = result.rows[0];
  return row ? toDecision(row) : null;
}
