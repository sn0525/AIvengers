import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  completeExperimentSession,
  getExperimentSession,
} from '@/lib/workspace/experiment-repository';

const requestSchema = z.object({
  reason: z.enum(['done', 'timeout', 'aborted']),
});
const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'reason が正しくありません');
  }
  const existing = await getExperimentSession(id);
  if (!existing) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  const session = await completeExperimentSession(id, parsed.data.reason);
  if (!session) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  return NextResponse.json({ session });
}
