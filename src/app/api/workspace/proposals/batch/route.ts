import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  BatchThemeAnswerError,
  applyDevelopmentThemeAnswers,
  listDevelopmentThemes,
} from '@/lib/workspace/themes';

const requestSchema = z.object({
  projectId: z.string().uuid(),
  answers: z
    .array(
      z.object({
        expertKey: z.enum(['pm', 'se', 'uiux', 'db', 'qa']),
        answer: z.string().trim().min(1).max(500),
      }),
    )
    .min(1)
    .max(5),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '回答内容を確認してください');
  }
  const uniqueExperts = new Set(
    parsed.data.answers.map((answer) => answer.expertKey),
  );
  if (uniqueExperts.size !== parsed.data.answers.length) {
    return jsonError(400, 'VALIDATION_ERROR', '同じAIの回答が重複しています');
  }

  const context = await getWorkspaceContext(parsed.data.projectId);
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  try {
    await applyDevelopmentThemeAnswers(
      context.project.id,
      parsed.data.answers,
    );
  } catch (error) {
    if (error instanceof BatchThemeAnswerError) {
      return jsonError(
        error.code === 'THEME_NOT_FOUND' ? 404 : 400,
        error.code,
        error.message,
      );
    }
    console.error('workspace batch proposals: save failed', error);
    return jsonError(
      500,
      'INTERNAL_ERROR',
      '提案の回答を保存できませんでした',
    );
  }

  return NextResponse.json({
    themes: await listDevelopmentThemes(context.project.id),
  });
}
