import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  getProjectFilePermission,
  setProjectFilePermission,
} from '@/lib/workspace/project-files-repository';

const requestSchema = z.object({
  projectId: z.string().uuid(),
  allowed: z.boolean(),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function PATCH(request: Request) {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const context = await getWorkspaceContext(parsed.data.projectId);
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  await setProjectFilePermission(context.project.id, parsed.data.allowed);
  return NextResponse.json({
    alwaysAllow: await getProjectFilePermission(context.project.id),
  });
}
