import { connection, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isDeepSeekConfigured } from '@/lib/ai/deepseek';

const DB_CHECK_TIMEOUT_MS = 1500;

export async function GET() {
  await connection();

  const startedAt = Date.now();
  let dbOk = true;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      query('SELECT 1'),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error('workspace health: DB check timed out')),
          DB_CHECK_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    dbOk = false;
    console.error('workspace health: DB check failed', error);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  const latencyMs = Date.now() - startedAt;
  const configured = isDeepSeekConfigured();
  const model = process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-flash';

  return NextResponse.json(
    {
      app: 'ok',
      db: { ok: dbOk, latencyMs },
      ai: { configured, model },
    },
    { status: 200 },
  );
}
