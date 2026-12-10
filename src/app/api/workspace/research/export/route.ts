import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { isResearchAuthorized } from '@/lib/workspace/research-auth';
import {
  buildEventsCsv,
  buildSummaryCsv,
  csvFileName,
} from '@/lib/workspace/research-csv';
import {
  getResearchEventRows,
  getResearchSummaryRows,
} from '@/lib/workspace/research-repository';

const querySchema = z.object({
  type: z.enum(['events', 'summary']),
  passcode: z.string().optional(),
});

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    type: url.searchParams.get('type'),
    passcode: url.searchParams.get('passcode') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'type を指定してください' } },
      { status: 400 },
    );
  }
  if (!isResearchAuthorized(parsed.data.passcode ?? null)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'パスコードが正しくありません' } },
      { status: 401 },
    );
  }

  const csv =
    parsed.data.type === 'events'
      ? buildEventsCsv(await getResearchEventRows())
      : buildSummaryCsv(await getResearchSummaryRows());
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${csvFileName(parsed.data.type)}"`,
      'Cache-Control': 'no-store',
    },
  });
}
