import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  createArtifact,
  listArtifacts,
} from '@/lib/workspace/artifacts-repository';
import { getMessageForProject } from '@/lib/workspace/chat-repository';

const artifactKindSchema = z.enum([
  'requirements',
  'design',
  'minutes',
  'note',
]);

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: artifactKindSchema,
  content: z.string().min(1).max(200000),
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
  const artifacts = await listArtifacts(context.project.id);
  return NextResponse.json({ artifacts });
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

  const artifact = await createArtifact({
    projectId: context.project.id,
    title: input.title,
    kind: input.kind,
    content: input.content,
    sourceMessageId: input.sourceMessageId ?? null,
  });
  return NextResponse.json({ artifact }, { status: 201 });
}
