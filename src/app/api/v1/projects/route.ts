import { NextResponse } from 'next/server';
import { getDemoUserId } from '@/lib/api/auth';
import { handleRoute } from '@/lib/api/http';
import { createProject, listProjects } from '@/lib/api/repository';
import {
  optionalString,
  parseBefore,
  parseLimit,
  readJson,
  requiredString,
} from '@/lib/api/validation';


export async function GET(request: Request) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const url = new URL(request.url);
    const limit = parseLimit(url.searchParams.get('limit'));
    const before = parseBefore(url.searchParams.get('before'));
    const result = await listProjects(userId, { limit, before });
    return NextResponse.json(result);
  });
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const userId = getDemoUserId();
    const body = await readJson(request);
    const name = requiredString(body, 'name', { min: 1, max: 100 });
    const description = optionalString(body, 'description', { max: 500 });

    const project = await createProject(userId, { name, description });
    return NextResponse.json(project, { status: 201 });
  });
}
