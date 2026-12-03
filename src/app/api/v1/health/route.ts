import { connection, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getAiProviderLabel,
  isDeepSeekConfigured,
} from '@/lib/ai/deepseek';


export async function GET() {
  await connection();
  let db: 'ok' | 'ng' = 'ok';
  try {
    await query('SELECT 1');
  } catch (error) {
    console.error('health: DB check failed', error);
    db = 'ng';
  }

  const configured = isDeepSeekConfigured();
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';

  return NextResponse.json(
    {
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      ai: {
        provider: getAiProviderLabel(),
        model,
        configured,
      },
      version: 'v1',
    },
    { status: db === 'ok' ? 200 : 503 },
  );
}
