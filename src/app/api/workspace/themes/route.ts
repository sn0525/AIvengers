import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';
import {
  getConversationForExpert,
  listConversations,
  listMessages,
} from '@/lib/workspace/chat-repository';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  generateDevelopmentThemes,
  generateExpertProposal,
  listDevelopmentThemes,
  saveDevelopmentThemes,
} from '@/lib/workspace/themes';

const schema = z.object({
  projectId: z.string().uuid(),
  conversationId: z.string().uuid().optional(),
  expertKey: z.enum(['pm', 'se', 'uiux', 'db', 'qa']).optional(),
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
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }

  const context = await getWorkspaceContext(parsed.data.projectId);
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const activeStep = context.steps.find((step) => step.status === 'active');
  const stepName = activeStep?.name ?? '未設定';
  const nextStepName = activeStep
    ? [...context.steps]
        .filter((step) => step.ordinal > activeStep.ordinal)
        .sort((left, right) => left.ordinal - right.ordinal)[0]?.name ?? 'なし'
    : 'なし';
  await initializeStoredApiKey();

  if (parsed.data.expertKey) {
    if (!parsed.data.conversationId) {
      return jsonError(400, 'VALIDATION_ERROR', '会話が必要です');
    }
    const conversation = await getConversationForExpert(
      parsed.data.conversationId,
      context.project.id,
      parsed.data.expertKey,
    );
    if (!conversation) {
      return jsonError(404, 'NOT_FOUND', 'AIの会話が見つかりません');
    }
    const messages = await listMessages(conversation.id);
    if (!messages.some((message) => message.role === 'assistant')) {
      return jsonError(400, 'NO_AI_ANSWER', '先にAIの回答を待ってください');
    }
    const currentThemes = await listDevelopmentThemes(context.project.id);
    const currentTheme = currentThemes.find(
      (theme) => theme.expertKey === parsed.data.expertKey,
    );
    try {
      const generated = await generateExpertProposal({
        projectName: context.project.name,
        expertKey: parsed.data.expertKey,
        stepName,
        nextStepName,
        theme: currentTheme?.theme ?? '',
        messages,
      });
      await saveDevelopmentThemes(
        context.project.id,
        { [parsed.data.expertKey]: generated },
        conversation.id,
        stepName,
      );
    } catch (error) {
      console.error('workspace themes: proposal update failed', error);
      return jsonError(
        502,
        'PROPOSAL_UPDATE_FAILED',
        '提案を更新できませんでした。もう一度お試しください',
      );
    }
    return NextResponse.json({
      themes: await listDevelopmentThemes(context.project.id),
    });
  }

  let conversation = parsed.data.conversationId
    ? await getConversationForExpert(
        parsed.data.conversationId,
        context.project.id,
        'team',
      )
    : null;
  if (!conversation) {
    const teamConversations = await listConversations(
      context.project.id,
      'team',
    );
    conversation = teamConversations[0] ?? null;
  }
  if (!conversation) {
    return jsonError(404, 'NOT_FOUND', '5体チームの会話が見つかりません');
  }
  const messages = await listMessages(conversation.id);
  if (!messages.some((message) => message.role === 'assistant')) {
    return jsonError(400, 'NO_TEAM_ANSWER', '先に5体チームの回答を待ってください');
  }

  try {
    const generated = await generateDevelopmentThemes(
      context.project.name,
      messages,
      stepName,
      nextStepName,
    );
    await saveDevelopmentThemes(
      context.project.id,
      generated,
      conversation.id,
      stepName,
    );
  } catch (error) {
    console.error('workspace themes: generation failed', error);
    return jsonError(
      502,
      'THEME_GENERATION_FAILED',
      '開発テーマを整理できませんでした。もう一度お試しください',
    );
  }

  return NextResponse.json({
    themes: await listDevelopmentThemes(context.project.id),
  });
}
