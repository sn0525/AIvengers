import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { createWorkspaceProject } from '@/lib/workspace/repository';

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(''),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', 'プロジェクト名を確認してください');
  }

  try {
    const project = await createWorkspaceProject(parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    console.error('workspace projects: create failed', error);
    return jsonError(500, 'INTERNAL_ERROR', 'プロジェクトを作成できませんでした');
  }
}
