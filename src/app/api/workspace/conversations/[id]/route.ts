import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  deleteConversation,
  getConversation,
  listMessages,
  updateConversationTitle,
} from '@/lib/workspace/chat-repository';
import { getWorkspaceContext } from '@/lib/workspace/repository';

const idSchema = z.string().uuid();
const updateSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(1).max(80),
});
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const conversation = await getConversation(id, workspace.project.id);
  if (!conversation) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  const messages = await listMessages(conversation.id);
  return NextResponse.json({ conversation, messages });
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '会話名を確認してください');
  }
  const conversation = await updateConversationTitle(
    id,
    parsed.data.projectId,
    parsed.data.title,
  );
  if (!conversation) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  return NextResponse.json({ conversation });
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  const url = new URL(request.url);
  const projectId = z.string().uuid().safeParse(url.searchParams.get('projectId'));
  if (!projectId.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'プロジェクトが必要です');
  }
  const deleted = await deleteConversation(id, projectId.data);
  if (!deleted) {
    return jsonError(404, 'NOT_FOUND', '会話が見つかりません');
  }
  return NextResponse.json({ ok: true });
}
