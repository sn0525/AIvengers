import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { deleteDocument } from '@/lib/workspace/documents-repository';

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: '資料が見つかりません' } },
      { status: 404 },
    );
  }

  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'プロジェクトが見つかりません' } },
      { status: 404 },
    );
  }

  const deleted = await deleteDocument(id, workspace.project.id);
  if (!deleted) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: '資料が見つかりません' } },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}
