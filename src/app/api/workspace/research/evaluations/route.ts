import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getParticipantById } from '@/lib/workspace/experiment-repository';
import { isResearchAuthorized } from '@/lib/workspace/research-auth';
import { saveEvaluation } from '@/lib/workspace/research-repository';

const score = z.number().int().min(0).max(4);
const requestSchema = z.object({
  participantId: z.string().uuid(),
  condition: z.enum(['A', 'B', 'C', 'D']),
  rater: z.enum(['R1', 'R2']),
  accuracy: score,
  evidence: score,
  comprehensiveness: score,
  consistency: score,
  note: z.string().max(2000).default(''),
  passcode: z.string().optional(),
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
    return jsonError(400, 'VALIDATION_ERROR', '評価は各観点0〜4で入力してください');
  }
  if (!isResearchAuthorized(parsed.data.passcode ?? null)) {
    return jsonError(401, 'UNAUTHORIZED', 'パスコードが正しくありません');
  }
  const participant = await getParticipantById(parsed.data.participantId);
  if (!participant) {
    return jsonError(404, 'NOT_FOUND', '参加者が見つかりません');
  }
  await saveEvaluation(parsed.data);
  return NextResponse.json({ ok: true });
}
