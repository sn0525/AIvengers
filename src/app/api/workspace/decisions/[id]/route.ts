import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { updateDecision } from '@/lib/workspace/decisions-repository';
import { WORKSPACE_DECISION_STATUSES } from '@/lib/workspace/decisions';

const patchSchema = z
  .object({
    body: z.string().trim().min(1).max(20000).optional(),
    rationale: z.string().trim().max(20000).optional(),
    status: z.enum(WORKSPACE_DECISION_STATUSES).optional(),
  })
  .refine(
    (value) =>
      value.body !== undefined ||
      value.rationale !== undefined ||
      value.status !== undefined,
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
    return jsonError(404, 'NOT_FOUND', '決定事項が見つかりません');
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
  const decision = await updateDecision(
    id,
    workspace.project.id,
    parsed.data,
  );
  if (!decision) {
    return jsonError(404, 'NOT_FOUND', '決定事項が見つかりません');
  }
  return NextResponse.json({ decision });
}
