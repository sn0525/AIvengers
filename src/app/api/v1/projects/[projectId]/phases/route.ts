import { NextResponse } from 'next/server';
import { getDemoUserId } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/errors';
import { handleRoute } from '@/lib/api/http';
import { listPhases } from '@/lib/api/repository';
import { isUuid } from '@/lib/api/validation';


type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const { projectId } = await context.params;
    if (!isUuid(projectId)) {
      throw new ApiError('NOT_FOUND', 'プロジェクトが見つかりません', 404);
    }
    const result = await listPhases(userId, projectId);
    return NextResponse.json({
      items: result.phases,
      currentPhaseId: result.currentPhaseId,
      nextPhaseId: result.nextPhaseId,
    });
  });
}
