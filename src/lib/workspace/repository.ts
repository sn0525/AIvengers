import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';

export type WorkspaceContextProject = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceContextStep = {
  id: string;
  projectId: string;
  ordinal: number;
  name: string;
  status: 'todo' | 'active' | 'done';
  startedAt: string | null;
  completedAt: string | null;
};

export type WorkspaceContextDocument = {
  id: string;
  projectId: string;
  title: string;
  kind: 'md' | 'txt' | 'paste';
  charCount: number;
  chunkCount: number;
  hasEmbedding: boolean;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  createdAt: string;
};

export type WorkspaceContextDecision = {
  id: string;
  projectId: string;
  code: string;
  body: string;
  rationale: string;
  status: 'proposed' | 'agreed' | 'rejected';
  createdAt: string;
};

export type WorkspaceContext = {
  project: WorkspaceContextProject;
  steps: WorkspaceContextStep[];
  documents: WorkspaceContextDocument[];
  decisions: WorkspaceContextDecision[];
};

type ProjectRow = QueryResultRow & {
  id: string;
  name: string;
  description: string;
  created_at: Date | string;
  updated_at: Date | string;
};

type StepRow = QueryResultRow & {
  id: string;
  project_id: string;
  ordinal: number;
  name: string;
  status: 'todo' | 'active' | 'done';
  started_at: Date | string | null;
  completed_at: Date | string | null;
};

type DocumentRow = QueryResultRow & {
  id: string;
  project_id: string;
  title: string;
  kind: 'md' | 'txt' | 'paste';
  char_count: number;
  chunk_count: number;
  has_embedding: boolean;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  created_at: Date | string;
};

type DecisionRow = QueryResultRow & {
  id: string;
  project_id: string;
  code: string;
  body: string;
  rationale: string;
  status: 'proposed' | 'agreed' | 'rejected';
  created_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

/**
 * プロジェクトタブ用の一覧。資料や会話は含めない。
 */
export async function listWorkspaceProjects(): Promise<
  WorkspaceContextProject[]
> {
  const result = await query<ProjectRow>(
    `SELECT id, name, description, created_at, updated_at
       FROM ws_projects
      ORDER BY created_at, id`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }));
}

function toProject(row: ProjectRow): WorkspaceContextProject {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function updateWorkspaceProject(
  projectId: string,
  input: { name: string; description: string },
): Promise<WorkspaceContextProject | null> {
  const result = await query<ProjectRow>(
    `UPDATE ws_projects
        SET name = $2, description = $3
      WHERE id = $1
      RETURNING id, name, description, created_at, updated_at`,
    [projectId, input.name, input.description],
  );
  const row = result.rows[0];
  return row ? toProject(row) : null;
}

export async function deleteWorkspaceProject(
  projectId: string,
): Promise<boolean> {
  const result = await query(`DELETE FROM ws_projects WHERE id = $1`, [
    projectId,
  ]);
  return (result.rowCount ?? 0) > 0;
}

/**
 * 新しいプロジェクトと 5 工程を作成する。
 * 最初の工程だけ active にし、残りは todo にする。
 */
export async function createWorkspaceProject(input: {
  name: string;
  description: string;
}): Promise<WorkspaceContextProject> {
  return withTransaction(async (client) => {
    const projectResult = await client.query<ProjectRow>(
      `INSERT INTO ws_projects (name, description)
       VALUES ($1, $2)
       RETURNING id, name, description, created_at, updated_at`,
      [input.name, input.description],
    );
    const project = projectResult.rows[0];
    if (!project) throw new Error('プロジェクトの作成に失敗しました');

    const steps = [
      { ordinal: 1, name: '背景整理', status: 'active' },
      { ordinal: 2, name: '要件定義', status: 'todo' },
      { ordinal: 3, name: '設計レビュー', status: 'todo' },
      { ordinal: 4, name: '実装・検証', status: 'todo' },
      { ordinal: 5, name: '評価', status: 'todo' },
    ] as const;

    for (const step of steps) {
      await client.query(
        `INSERT INTO ws_steps
           (project_id, ordinal, name, status, started_at)
         VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'active' THEN now() ELSE NULL END)`,
        [project.id, step.ordinal, step.name, step.status],
      );
    }

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      createdAt: toIso(project.created_at),
      updatedAt: toIso(project.updated_at),
    };
  });
}

/**
 * ワークスペースの初期表示に必要な文脈をまとめて返す。
 * projectId を省略した場合は先頭プロジェクト。
 */
export async function getWorkspaceContext(
  projectId?: string,
): Promise<WorkspaceContext | null> {
  const projectResult = projectId
    ? await query<ProjectRow>(
        `SELECT id, name, description, created_at, updated_at
           FROM ws_projects
          WHERE id = $1
          LIMIT 1`,
        [projectId],
      )
    : await query<ProjectRow>(
        `SELECT id, name, description, created_at, updated_at
           FROM ws_projects
          ORDER BY created_at, id
          LIMIT 1`,
      );
  const project = projectResult.rows[0];
  if (!project) {
    return null;
  }

  const [stepResult, documentResult, decisionResult] = await Promise.all([
    query<StepRow>(
      `SELECT id, project_id, ordinal, name, status, started_at, completed_at
         FROM ws_steps
        WHERE project_id = $1
        ORDER BY ordinal, id`,
      [project.id],
    ),
    query<DocumentRow>(
      `SELECT d.id, d.project_id, d.title, d.kind, d.char_count,
              (SELECT count(*)::int FROM ws_chunks c
                WHERE c.document_id = d.id) AS chunk_count,
              EXISTS (
                SELECT 1 FROM ws_chunks c
                 WHERE c.document_id = d.id
                   AND c.embedding IS NOT NULL
              ) AS has_embedding,
              d.status, d.error, d.created_at
         FROM ws_documents d
        WHERE d.project_id = $1
        ORDER BY d.created_at DESC, d.id`,
      [project.id],
    ),
    query<DecisionRow>(
      `SELECT id, project_id, code, body, rationale, status, created_at
         FROM ws_decisions
        WHERE project_id = $1
        ORDER BY created_at DESC, id`,
      [project.id],
    ),
  ]);

  return {
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      createdAt: toIso(project.created_at),
      updatedAt: toIso(project.updated_at),
    },
    steps: stepResult.rows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      ordinal: row.ordinal,
      name: row.name,
      status: row.status,
      startedAt: toIsoOrNull(row.started_at),
      completedAt: toIsoOrNull(row.completed_at),
    })),
    documents: documentResult.rows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      title: row.title,
      kind: row.kind,
      charCount: row.char_count,
      chunkCount: row.chunk_count,
      hasEmbedding: row.has_embedding,
      status: row.status,
      error: row.error,
      createdAt: toIso(row.created_at),
    })),
    decisions: decisionResult.rows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      code: row.code,
      body: row.body,
      rationale: row.rationale,
      status: row.status,
      createdAt: toIso(row.created_at),
    })),
  };
}
