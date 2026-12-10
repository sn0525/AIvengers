import { connection, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isDeepSeekConfigured } from '@/lib/ai/deepseek';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';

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
  await initializeStoredApiKey();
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
