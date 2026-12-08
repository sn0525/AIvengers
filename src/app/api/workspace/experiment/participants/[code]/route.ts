import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { getParticipantByCode } from '@/lib/workspace/experiment-repository';

const codeSchema = z.string().trim().regex(/^P\d{2,3}$/i);
type Context = { params: Promise<{ code: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(_request: Request, context: Context) {
  await connection();
  const { code } = await context.params;
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) {
    return jsonError(404, 'NOT_FOUND', 'コードを確認してください');
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const detail = await getParticipantByCode(parsed.data.toUpperCase());
  if (!detail) {
    return jsonError(404, 'NOT_FOUND', 'コードを確認してください');
  }
  return NextResponse.json({
    ...detail,
    projectId: workspace.project.id,
  });
}
