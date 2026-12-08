import 'server-only';
import type { QueryResultRow } from 'pg';
import { query } from '@/lib/db';

export type WorkspaceArtifactKind =
  | 'requirements'
  | 'design'
  | 'minutes'
  | 'note';

export type WorkspaceArtifact = {
  id: string;
  projectId: string;
  title: string;
  kind: WorkspaceArtifactKind;
  content: string;
  sourceMessageId: string | null;
  createdAt: string;
  updatedAt: string;
};

type ArtifactRow = QueryResultRow & {
  id: string;
  project_id: string;
  title: string;
  kind: WorkspaceArtifactKind;
  content: string;
  source_message_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toArtifact(row: ArtifactRow): WorkspaceArtifact {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    kind: row.kind,
    content: row.content,
    sourceMessageId: row.source_message_id,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function listArtifacts(
  projectId: string,
): Promise<WorkspaceArtifact[]> {
  const result = await query<ArtifactRow>(
    `SELECT id, project_id, title, kind, content, source_message_id,
            created_at, updated_at
       FROM ws_artifacts
      WHERE project_id = $1
      ORDER BY updated_at DESC, id`,
    [projectId],
  );
  return result.rows.map(toArtifact);
}

export async function getArtifact(
  artifactId: string,
  projectId: string,
): Promise<WorkspaceArtifact | null> {
  const result = await query<ArtifactRow>(
    `SELECT id, project_id, title, kind, content, source_message_id,
            created_at, updated_at
       FROM ws_artifacts
      WHERE id = $1 AND project_id = $2`,
    [artifactId, projectId],
  );
  const row = result.rows[0];
  return row ? toArtifact(row) : null;
}

export async function createArtifact(input: {
  projectId: string;
  title: string;
  kind: WorkspaceArtifactKind;
  content: string;
  sourceMessageId?: string | null;
}): Promise<WorkspaceArtifact> {
  const result = await query<ArtifactRow>(
    `INSERT INTO ws_artifacts
       (project_id, title, kind, content, source_message_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, project_id, title, kind, content, source_message_id,
               created_at, updated_at`,
    [
      input.projectId,
      input.title,
      input.kind,
      input.content,
      input.sourceMessageId ?? null,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('成果物の作成に失敗しました');
  return toArtifact(row);
}

export async function updateArtifact(
  artifactId: string,
  projectId: string,
  input: {
    title?: string;
    kind?: WorkspaceArtifactKind;
    content?: string;
  },
): Promise<WorkspaceArtifact | null> {
  const result = await query<ArtifactRow>(
    `UPDATE ws_artifacts
        SET title = COALESCE($3, title),
            kind = COALESCE($4, kind),
            content = COALESCE($5, content)
      WHERE id = $1 AND project_id = $2
      RETURNING id, project_id, title, kind, content, source_message_id,
                created_at, updated_at`,
    [
      artifactId,
      projectId,
      input.title ?? null,
      input.kind ?? null,
      input.content ?? null,
    ],
  );
  const row = result.rows[0];
  return row ? toArtifact(row) : null;
}

export async function deleteArtifact(
  artifactId: string,
  projectId: string,
): Promise<boolean> {
  const result = await query(
    `DELETE FROM ws_artifacts WHERE id = $1 AND project_id = $2`,
    [artifactId, projectId],
  );
  return (result.rowCount ?? 0) > 0;
}
