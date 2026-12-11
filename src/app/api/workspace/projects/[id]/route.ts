import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  deleteWorkspaceProject,
  updateWorkspaceProject,
} from '@/lib/workspace/repository';

const idSchema = z.string().uuid();
const updateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(''),
});
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function PATCH(request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'プロジェクト名を確認してください');
  }
  const project = await updateWorkspaceProject(id, parsed.data);
  if (!project) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  return NextResponse.json({ project });
}

export async function DELETE(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const deleted = await deleteWorkspaceProject(id);
  if (!deleted) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  return NextResponse.json({ ok: true });
}
