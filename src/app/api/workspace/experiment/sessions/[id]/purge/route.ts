import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getExperimentSession,
  purgeExperimentConversations,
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
  const session = await getExperimentSession(id);
  if (!session) {
    return jsonError(404, 'NOT_FOUND', 'セッションが見つかりません');
  }
  const deleted = await purgeExperimentConversations(id);
  return NextResponse.json({ deleted });
}
