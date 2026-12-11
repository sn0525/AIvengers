import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { getMessageForProject } from '@/lib/workspace/chat-repository';
import {
  listTickets,
  replaceTickets,
} from '@/lib/workspace/tickets-repository';
import {
  TaskBreakdownSchema,
} from '@/lib/workspace/task-breakdown';

const saveSchema = z.object({
  sourceMessageId: z.string().uuid().nullable().optional(),
  tickets: TaskBreakdownSchema.shape.tickets,
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET() {
  await connection();
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const tickets = await listTickets(context.project.id);
  return NextResponse.json({ tickets });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'チケットの入力内容を確認してください');
  }

  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const sourceMessageId = parsed.data.sourceMessageId ?? null;
  if (sourceMessageId) {
    const message = await getMessageForProject(
      sourceMessageId,
      context.project.id,
    );
    if (!message || message.role !== 'assistant') {
      return jsonError(400, 'INVALID_MESSAGE', '元の回答が見つかりません');
    }
  }

  const tickets = await replaceTickets(
    context.project.id,
    sourceMessageId,
    parsed.data.tickets,
  );
  return NextResponse.json({ tickets }, { status: 201 });
}
