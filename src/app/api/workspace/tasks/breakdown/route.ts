import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AiError, streamChatCompletion } from '@/lib/ai/deepseek';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';
import type { ChatMessage } from '@/lib/ai/types';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { getMessageForProject } from '@/lib/workspace/chat-repository';
import {
  parseTaskBreakdown,
  TASK_BREAKDOWN_SYSTEM_PROMPT,
  type TaskTicket,
} from '@/lib/workspace/task-breakdown';

const requestSchema = z.object({
  messageId: z.string().uuid(),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

async function requestTickets(
  answer: string,
  withCorrection: boolean,
): Promise<TaskTicket[] | null> {
  const messages: ChatMessage[] = [
    { role: 'system', content: TASK_BREAKDOWN_SYSTEM_PROMPT },
    { role: 'user', content: answer },
  ];
  if (withCorrection) {
    messages.push({
      role: 'user',
      content:
        '前回の出力は JSON スキーマに適合しませんでした。説明文やコードフェンスを付けず、指定された JSON オブジェクトだけを再出力してください。',
    });
  }

  let text = '';
  for await (const chunk of streamChatCompletion(messages, {
    temperature: 0.2,
    thinking: false,
    maxTokens: 2048,
  })) {
    if (chunk.delta) text += chunk.delta;
  }
  return parseTaskBreakdown(text);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'messageId が必要です');
  }

  await initializeStoredApiKey();
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }
  const message = await getMessageForProject(
    parsed.data.messageId,
    context.project.id,
  );
  if (!message || message.role !== 'assistant') {
    return jsonError(400, 'INVALID_MESSAGE', '元の回答が見つかりません');
  }

  try {
    const first = await requestTickets(message.content, false);
    const tickets = first ?? (await requestTickets(message.content, true));
    if (!tickets) {
      return jsonError(
        422,
        'TASK_BREAKDOWN_INVALID',
        'タスク案を生成できませんでした。もう一度お試しください。',
      );
    }
    return NextResponse.json({ tickets });
  } catch (error) {
    if (error instanceof AiError) {
      return jsonError(error.httpStatus, error.code, error.message);
    }
    console.error('workspace tasks: breakdown failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'タスク案を生成できませんでした');
  }
}
