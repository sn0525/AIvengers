import { NextResponse } from 'next/server';
import { getDemoUserId } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/errors';
import { handleRoute } from '@/lib/api/http';
import { updatePhase, type PhaseStatus } from '@/lib/api/repository';
import {
  isUuid,
  optionalDate,
  optionalString,
  readJson,
} from '@/lib/api/validation';


type Context = { params: Promise<{ projectId: string; phaseId: string }> };

const STATUSES: PhaseStatus[] = [
  'not_started',
  'in_progress',
  'done',
  'skipped',
];

export async function PATCH(request: Request, context: Context) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const { projectId, phaseId } = await context.params;
    if (!isUuid(projectId) || !isUuid(phaseId)) {
      throw new ApiError('NOT_FOUND', 'プロジェクトまたは工程が見つかりません', 404);
    }

    const body = await readJson(request);
    const rawStatus = body.status;
    if (
      rawStatus !== undefined &&
      (typeof rawStatus !== 'string' ||
        !STATUSES.includes(rawStatus as PhaseStatus))
    ) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'status が正しくありません',
        400,
        { details: [{ field: 'status', reason: 'invalid_enum' }] },
      );
    }

    const status =
      rawStatus === undefined ? undefined : (rawStatus as PhaseStatus);
    const assignee = optionalString(body, 'assignee', { max: 50 });
    const dueDate = optionalDate(body, 'dueDate');

    const result = await updatePhase(userId, projectId, phaseId, {
      ...(status !== undefined ? { status } : {}),
      ...(assignee !== undefined ? { assignee } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
    });
    return NextResponse.json(result);
  });
}
