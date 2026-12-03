import { NextResponse } from 'next/server';
import { getDemoUserId } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/errors';
import { handleRoute } from '@/lib/api/http';
import {
  getProject,
  softDeleteProject,
  updateProject,
} from '@/lib/api/repository';
import {
  isUuid,
  optionalString,
  readJson,
} from '@/lib/api/validation';


type Context = { params: Promise<{ projectId: string }> };

async function projectIdFrom(context: Context): Promise<string> {
  const { projectId } = await context.params;
  if (!isUuid(projectId)) {
    throw new ApiError('NOT_FOUND', 'プロジェクトが見つかりません', 404);
  }
  return projectId;
}

export async function GET(_request: Request, context: Context) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const projectId = await projectIdFrom(context);
    const project = await getProject(userId, projectId);
    return NextResponse.json(project);
  });
}

export async function PATCH(request: Request, context: Context) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const projectId = await projectIdFrom(context);
    const body = await readJson(request);
    const name = optionalString(body, 'name', { max: 100 });
    const description = optionalString(body, 'description', { max: 500 });

    const project = await updateProject(userId, projectId, {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
    });
    return NextResponse.json(project);
  });
}

export async function DELETE(_request: Request, context: Context) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const projectId = await projectIdFrom(context);
    await softDeleteProject(userId, projectId);
    return new NextResponse(null, { status: 204 });
  });
}
