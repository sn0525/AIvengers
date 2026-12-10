import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getParticipantById,
  saveSusResponse,
} from '@/lib/workspace/experiment-repository';
import { calculateSusScore } from '@/lib/workspace/sus';

const requestSchema = z.object({
  participantId: z.string().uuid(),
  answers: z
    .array(z.number().int().min(1).max(5))
    .length(10),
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
    return jsonError(400, 'VALIDATION_ERROR', 'SUS は10問すべて1〜5で回答してください');
  }
  const participant = await getParticipantById(parsed.data.participantId);
  if (!participant) {
    return jsonError(404, 'NOT_FOUND', '参加者が見つかりません');
  }
  const score = calculateSusScore(parsed.data.answers);
  await saveSusResponse(participant.id, parsed.data.answers, score);
  return NextResponse.json({ score });
}
