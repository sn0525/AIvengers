import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  createParticipant,
  ParticipantExistsError,
} from '@/lib/workspace/experiment-repository';

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^P\d{2,3}$/i)
    .optional(),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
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
    return jsonError(400, 'VALIDATION_ERROR', '参加者コードは P01 形式で指定してください');
  }
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  try {
    const result = await createParticipant(parsed.data.code);
    return NextResponse.json(
      {
        projectId: context.project.id,
        participant: result.participant,
        sessions: result.sessions,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ParticipantExistsError) {
      return jsonError(409, 'PARTICIPANT_EXISTS', 'その参加者コードは既に存在します');
    }
    console.error('experiment participants: create failed', error);
    return jsonError(500, 'INTERNAL_ERROR', '参加者を作成できませんでした');
  }
}

export async function GET() {
  await connection();
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  return NextResponse.json({ projectId: context.project.id });
}
