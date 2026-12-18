import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { errorResponse } from "@/lib/apiError";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const projectId = sp.get("projectId");
  let limit = sp.get("limit") !== null ? Number(sp.get("limit")) : DEFAULT_LIMIT;
  const offset = sp.get("offset") !== null ? Number(sp.get("offset")) : 0;

  if (!projectId || !UUID_RE.test(projectId)) {
    return errorResponse("INVALID_INPUT", "projectIdが不正です", 400);
  }
  if (!Number.isInteger(limit) || limit < 1) {
    return errorResponse("INVALID_INPUT", "limitは1以上の整数で指定してください", 400);
  }
  if (limit > MAX_LIMIT) {
    limit = MAX_LIMIT;
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return errorResponse("INVALID_INPUT", "offsetが不正です", 400);
  }

  try {
    const { rows } = await query(
      `SELECT id, title, created_at
         FROM chats
        WHERE project_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2 OFFSET $3`,
      [projectId, limit, offset]
    );
    return NextResponse.json({ chats: rows, limit, offset });
  } catch (e) {
    console.error(e);
    return errorResponse("DB_ERROR", "会話一覧を取得できませんでした", 500);
  }
}