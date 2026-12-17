import 'server-only';
import { query, withTransaction } from '@/lib/db';
import {
  MAX_FILE_OPERATIONS,
  MAX_PROJECT_FILES,
  MAX_PROJECT_FILE_CHARS,
  normalizeProjectFilePath,
  type ProjectFileOperation,
  type ProjectFileRecord,
} from './file-types';

const TOOL = 'file_operations';

type FileRow = {
  id: string;
  project_id: string;
  path: string;
  content: string;
  created_at: Date | string;
  updated_at: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toFile(row: FileRow): ProjectFileRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    path: row.path,
    content: row.content,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export class ProjectFileOperationError extends Error {
  readonly code: 'INVALID_PATH' | 'INVALID_CONTENT' | 'TOO_MANY_FILES';

  constructor(
    code: 'INVALID_PATH' | 'INVALID_CONTENT' | 'TOO_MANY_FILES',
    message: string,
  ) {
    super(message);
    this.name = 'ProjectFileOperationError';
    this.code = code;
  }
}

export async function listProjectFiles(
  projectId: string,
): Promise<ProjectFileRecord[]> {
  const result = await query<FileRow>(
    `SELECT id, project_id, path, content, created_at, updated_at
       FROM ws_project_files
      WHERE project_id = $1
      ORDER BY path`,
    [projectId],
  );
  return result.rows.map(toFile);
}

export async function getProjectFilePermission(
  projectId: string,
): Promise<boolean> {
  const result = await query<{ allowed: boolean }>(
    `SELECT allowed
       FROM ws_project_ai_permissions
      WHERE project_id = $1 AND tool = $2`,
    [projectId, TOOL],
  );
  return Boolean(result.rows[0]?.allowed);
}

export async function setProjectFilePermission(
  projectId: string,
  allowed: boolean,
): Promise<void> {
  await query(
    `INSERT INTO ws_project_ai_permissions (project_id, tool, allowed, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (project_id, tool)
     DO UPDATE SET allowed = EXCLUDED.allowed, updated_at = now()`,
    [projectId, TOOL, allowed],
  );
}

export async function applyProjectFileOperations(
  projectId: string,
  operations: readonly ProjectFileOperation[],
): Promise<ProjectFileRecord[]> {
  if (operations.length === 0) return listProjectFiles(projectId);
  if (operations.length > MAX_FILE_OPERATIONS) {
    throw new Error('ファイル操作が多すぎます');
  }

  await withTransaction(async (client) => {
    await client.query(
      `SELECT id FROM ws_projects WHERE id = $1 FOR UPDATE`,
      [projectId],
    );

    for (const operation of operations) {
      const path = normalizeProjectFilePath(operation.path);
      if (!path) {
        throw new ProjectFileOperationError(
          'INVALID_PATH',
          'ファイルパスが正しくありません',
        );
      }

      if (operation.action === 'write') {
        if (operation.content.length > MAX_PROJECT_FILE_CHARS) {
          throw new ProjectFileOperationError(
            'INVALID_CONTENT',
            'ファイルの内容が大きすぎます',
          );
        }
        await client.query(
          `INSERT INTO ws_project_files (project_id, path, content, updated_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (project_id, path)
           DO UPDATE SET content = EXCLUDED.content, updated_at = now()`,
          [projectId, path, operation.content],
        );
      } else {
        await client.query(
          `DELETE FROM ws_project_files
            WHERE project_id = $1 AND path = $2`,
          [projectId, path],
        );
      }
    }

    const count = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM ws_project_files
        WHERE project_id = $1`,
      [projectId],
    );
    if (Number(count.rows[0]?.count ?? 0) > MAX_PROJECT_FILES) {
      throw new ProjectFileOperationError(
        'TOO_MANY_FILES',
        'ファイル数が上限を超えています',
      );
    }
  });

  return listProjectFiles(projectId);
}
