import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  applyProjectFileOperations,
  getProjectFilePermission,
  listProjectFiles,
} from '@/lib/workspace/project-files-repository';
import { FileProposalError, proposeProjectFileOperations } from '@/lib/workspace/project-files-ai';

const requestSchema = z.object({
  projectId: z.string().uuid(),
  expertKey: z.enum(['pm', 'se', 'uiux', 'db', 'qa']).default('pm'),
  instruction: z.string().trim().min(1).max(2000),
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
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '依頼内容を確認してください');
  }

  const context = await getWorkspaceContext(parsed.data.projectId);
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  await initializeStoredApiKey();
  try {
    const files = await listProjectFiles(context.project.id);
    const proposal = await proposeProjectFileOperations({
      context,
      expertKey: parsed.data.expertKey,
      instruction: parsed.data.instruction,
      files,
    });

    if (proposal.operations.length === 0) {
      return NextResponse.json({
        summary: proposal.summary,
        operations: [],
        applied: false,
        files,
        alwaysAllow: await getProjectFilePermission(context.project.id),
      });
    }

    const alwaysAllow = await getProjectFilePermission(context.project.id);
    if (alwaysAllow) {
      const updated = await applyProjectFileOperations(
        context.project.id,
        proposal.operations,
      );
      return NextResponse.json({
        summary: proposal.summary,
        operations: proposal.operations,
        applied: true,
        files: updated,
        alwaysAllow: true,
      });
    }

    return NextResponse.json({
      summary: proposal.summary,
      operations: proposal.operations,
      applied: false,
      files,
      alwaysAllow: false,
    });
  } catch (error) {
    if (error instanceof FileProposalError) {
      console.error('workspace files: proposal invalid', error);
      return jsonError(
        502,
        'FILE_PROPOSAL_FAILED',
        'ファイル操作の計画を作れませんでした。もう一度お試しください',
      );
    }
    console.error('workspace files: proposal failed', error);
    return jsonError(
      502,
      'FILE_PROPOSAL_FAILED',
      'ファイル操作の計画を作れませんでした。もう一度お試しください',
    );
  }
}
