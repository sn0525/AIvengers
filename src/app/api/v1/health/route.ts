import { connection, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getAiKeyStatus } from '@/lib/ai/api-key-store';


export async function GET() {
  await connection();
  let db: 'ok' | 'ng' = 'ok';
  try {
    await query('SELECT 1');
  } catch (error) {
    console.error('health: DB check failed', error);
    db = 'ng';
  }

  const aiStatus = await getAiKeyStatus();

  return NextResponse.json(
    {
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      ai: {
        provider: aiStatus.provider,
        model: aiStatus.model,
        configured: aiStatus.configured,
      },
      version: 'v1',
    },
    { status: db === 'ok' ? 200 : 503 },
  );
}
