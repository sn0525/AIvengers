import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';

export type WorkspaceDocumentDetail = {
  id: string;
  projectId: string;
  title: string;
  kind: 'md' | 'txt' | 'paste';
  content: string;
  charCount: number;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  createdAt: string;
};

export type DocumentChunkInput = {
  ordinal: number;
  heading: string;
  content: string;
  charCount: number;
  embedding: number[] | null;
};

type DocumentRow = QueryResultRow & {
  id: string;
  project_id: string;
  title: string;
  kind: 'md' | 'txt' | 'paste';
  content: string;
  char_count: number;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  created_at: Date | string;
};

function toDocument(row: DocumentRow): WorkspaceDocumentDetail {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    kind: row.kind,
    content: row.content,
    charCount: row.char_count,
    status: row.status,
    error: row.error,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

export async function createDocument(input: {
  projectId: string;
  title: string;
  kind: 'md' | 'txt' | 'paste';
  content: string;
}): Promise<WorkspaceDocumentDetail> {
  const result = await query<DocumentRow>(
    `INSERT INTO ws_documents
       (project_id, title, kind, content, char_count, status)
     VALUES ($1, $2, $3, $4, $5, 'processing')
     RETURNING id, project_id, title, kind, content, char_count,
               status, error, created_at`,
    [
      input.projectId,
      input.title,
      input.kind,
      input.content,
      input.content.length,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('資料の作成に失敗しました');
  return toDocument(row);
}

export async function getDocument(
  documentId: string,
  projectId: string,
): Promise<WorkspaceDocumentDetail | null> {
  const result = await query<DocumentRow>(
    `SELECT id, project_id, title, kind, content, char_count,
            status, error, created_at
       FROM ws_documents
      WHERE id = $1 AND project_id = $2`,
    [documentId, projectId],
  );
  const row = result.rows[0];
  return row ? toDocument(row) : null;
}

export async function replaceDocumentChunks(
  documentId: string,
  chunks: readonly DocumentChunkInput[],
  charCount: number,
): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(`DELETE FROM ws_chunks WHERE document_id = $1`, [
      documentId,
    ]);

    for (const chunk of chunks) {
      const embedding = chunk.embedding
        ? JSON.stringify(chunk.embedding)
        : null;
      await client.query(
        `INSERT INTO ws_chunks
           (document_id, ordinal, heading, content, char_count, embedding)
         VALUES ($1, $2, $3, $4, $5, $6::vector)`,
        [
          documentId,
          chunk.ordinal,
          chunk.heading,
          chunk.content,
          chunk.charCount,
          embedding,
        ],
      );
    }

    await client.query(
      `UPDATE ws_documents
          SET status = 'ready',
              error = NULL,
              char_count = $2
        WHERE id = $1`,
      [documentId, charCount],
    );
  });
}

export async function markDocumentFailed(
  documentId: string,
  error: string,
): Promise<void> {
  await query(
    `UPDATE ws_documents
        SET status = 'failed',
            error = $2
      WHERE id = $1`,
    [documentId, error],
  );
}

export async function deleteDocument(
  documentId: string,
  projectId: string,
): Promise<boolean> {
  const result = await query(
    `DELETE FROM ws_documents
      WHERE id = $1 AND project_id = $2`,
    [documentId, projectId],
  );
  return (result.rowCount ?? 0) > 0;
}
