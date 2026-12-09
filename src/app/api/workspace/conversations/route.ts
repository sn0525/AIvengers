import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  createConversation,
  listConversations,
} from '@/lib/workspace/chat-repository';

const expertSchema = z.enum(['team', 'pm', 'se', 'uiux', 'db', 'qa']);
const projectSchema = z.string().uuid();

const createSchema = z.object({
  projectId: projectSchema,
  expertKey: expertSchema,
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const projectId = projectSchema.safeParse(url.searchParams.get('projectId'));
  const expertKey = expertSchema.safeParse(url.searchParams.get('expertKey'));
  if (!projectId.success || !expertKey.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'プロジェクトと専門 AI が必要です');
  }

  const workspace = await getWorkspaceContext(projectId.data);
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const conversations = await listConversations(
    workspace.project.id,
    expertKey.data,
  );
  return NextResponse.json({ conversations });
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

  const workspace = await getWorkspaceContext(parsed.data.projectId);
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const conversation = await createConversation(
    workspace.project.id,
    parsed.data.expertKey,
  );
  return NextResponse.json({ conversation }, { status: 201 });
}
