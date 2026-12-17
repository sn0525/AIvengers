import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  ProjectFileOperationError,
  applyProjectFileOperations,
  getProjectFilePermission,
  setProjectFilePermission,
} from '@/lib/workspace/project-files-repository';
import { MAX_FILE_OPERATIONS } from '@/lib/workspace/file-types';

const operationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('write'),
    path: z.string().min(1).max(200),
    content: z.string().max(20000),
  }),
  z.object({
    action: z.literal('delete'),
    path: z.string().min(1).max(200),
  }),
]);

const requestSchema = z.object({
  projectId: z.string().uuid(),
  operations: z.array(operationSchema).min(1).max(MAX_FILE_OPERATIONS),
  remember: z.boolean().default(false),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'ファイル操作の内容を確認してください');
  }

  const context = await getWorkspaceContext(parsed.data.projectId);
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  try {
    const files = await applyProjectFileOperations(
      context.project.id,
      parsed.data.operations,
    );
    if (parsed.data.remember) {
      await setProjectFilePermission(context.project.id, true);
    }
    return NextResponse.json({
      files,
      alwaysAllow:
        parsed.data.remember ||
        (await getProjectFilePermission(context.project.id)),
    });
  } catch (error) {
    if (error instanceof ProjectFileOperationError) {
      return jsonError(400, error.code, error.message);
    }
    console.error('workspace files: execute failed', error);
    return jsonError(
      500,
      'INTERNAL_ERROR',
      'ファイル操作を保存できませんでした',
    );
  }
}
