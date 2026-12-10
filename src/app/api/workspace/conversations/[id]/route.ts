import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  getConversation,
  listMessages,
} from '@/lib/workspace/chat-repository';

const idSchema = z.string().uuid();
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
