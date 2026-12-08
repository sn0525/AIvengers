import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  getExperimentSession,
  getNextSessionIdForParticipant,
  getOrCreateExperimentConversation,
  startExperimentSession,
} from '@/lib/workspace/experiment-repository';

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const existing = await getExperimentSession(id);
  if (!existing) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  if (existing.status === 'completed' || existing.status === 'aborted') {
    return jsonError(409, 'SESSION_FINISHED', 'このセッションは終了しています');
  }
  const nextSessionId = await getNextSessionIdForParticipant(
    existing.participantId,
  );
  if (nextSessionId !== id) {
    return jsonError(409, 'SESSION_ORDER', 'この課題の順番ではありません');
  }
  const session = await startExperimentSession(id);
  if (!session) {
    return jsonError(409, 'SESSION_FINISHED', 'このセッションは開始できません');
  }
  const conversation = await getOrCreateExperimentConversation(
    workspace.project.id,
    session.id,
    session.condition,
  );
  return NextResponse.json({
    projectId: workspace.project.id,
    session,
    conversationId: conversation.id,
  });
}
