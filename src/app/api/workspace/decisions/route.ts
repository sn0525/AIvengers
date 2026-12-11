import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  createDecision,
  getNextDecisionCode,
  listDecisions,
} from '@/lib/workspace/decisions-repository';
import { WORKSPACE_DECISION_STATUSES } from '@/lib/workspace/decisions';
import { getMessageForProject } from '@/lib/workspace/chat-repository';

const statusSchema = z.enum(WORKSPACE_DECISION_STATUSES);
const createSchema = z.object({
  body: z.string().trim().min(1).max(20000),
  rationale: z.string().trim().max(20000).optional().default(''),
  status: statusSchema.optional().default('proposed'),
  sourceMessageId: z.string().uuid().nullable().optional(),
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
  const [decisions, nextCode] = await Promise.all([
    listDecisions(context.project.id),
    getNextDecisionCode(context.project.id),
  ]);
  return NextResponse.json({ decisions, nextCode });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const input = parsed.data;
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  if (input.sourceMessageId) {
    const message = await getMessageForProject(
      input.sourceMessageId,
      context.project.id,
    );
    if (!message || message.role !== 'assistant') {
      return jsonError(400, 'INVALID_MESSAGE', '元の回答が見つかりません');
    }
  }

  const decision = await createDecision({
    projectId: context.project.id,
    body: input.body,
    rationale: input.rationale,
    status: input.status,
    sourceMessageId: input.sourceMessageId ?? null,
  });
  return NextResponse.json({ decision }, { status: 201 });
}
