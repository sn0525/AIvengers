import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  EXPERIMENT_EVENT_TYPES,
  sanitizeEventPayload,
} from '@/lib/workspace/experiment-events';
import {
  createExperimentEvents,
  getExperimentSession,
  type ExperimentEventRecord,
} from '@/lib/workspace/experiment-repository';

const dateString = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)),
  '日時が正しくありません',
);

const eventSchema = z.object({
  eventUid: z.string().uuid(),
  type: z.enum(EXPERIMENT_EVENT_TYPES),
  step: z.string().max(50).optional().default(''),
  payload: z.unknown().optional(),
  occurredAt: dateString,
  clientTs: dateString.nullable().optional(),
});

const requestSchema = z.object({
  sessionId: z.string().uuid(),
  events: z.array(eventSchema).min(1).max(50),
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
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'イベントは最大50件までです');
  }
  const session = await getExperimentSession(parsed.data.sessionId);
  if (!session) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }

  const events: ExperimentEventRecord[] = parsed.data.events.map((event) => ({
    eventUid: event.eventUid,
    type: event.type,
    step: event.step,
    payload: sanitizeEventPayload(event.type, event.payload),
    occurredAt: event.occurredAt,
    clientTs: event.clientTs ?? null,
  }));

  try {
    const result = await createExperimentEvents(session.id, events);
    return NextResponse.json(result);
  } catch (error) {
    console.error('experiment events: save failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'イベントを保存できませんでした');
  }
}
