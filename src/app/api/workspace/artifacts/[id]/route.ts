import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  deleteArtifact,
  updateArtifact,
} from '@/lib/workspace/artifacts-repository';

const artifactKindSchema = z.enum([
  'requirements',
  'design',
  'minutes',
  'note',
]);

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    kind: artifactKindSchema.optional(),
    content: z.string().min(1).max(200000).optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.kind !== undefined ||
      value.content !== undefined,
    { message: '更新する項目がありません' },
  );

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '成果物が見つかりません');
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const artifact = await updateArtifact(id, workspace.project.id, parsed.data);
  if (!artifact) {
    return jsonError(404, 'NOT_FOUND', '成果物が見つかりません');
  }
  return NextResponse.json({ artifact });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '成果物が見つかりません');
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const deleted = await deleteArtifact(id, workspace.project.id);
  if (!deleted) {
    return jsonError(404, 'NOT_FOUND', '成果物が見つかりません');
  }
  return NextResponse.json({ ok: true });
}
