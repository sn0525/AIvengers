import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = ['user', 'assistant', 'system'] as const;
type Role = (typeof ROLES)[number];
const MAX_CONTENT_LENGTH = 20_000;

type Ctx = { params: Promise<{ id: string }> };

type MessageRow = {
  id: string;
  chat_id: string;
  role: Role;
  specialist_id: string | null;
  content: string;
  created_at: string;
};

function errorResponse(code: string, status: number) {
  return NextResponse.json({ error: code }, { status });
}

async function chatExists(chatId: string): Promise<boolean> {
  const result = await query(
    'SELECT 1 FROM chats WHERE id = $1 AND deleted_at IS NULL',
    [chatId],
  );
  return (result.rowCount ?? 0) > 0;
}

// 履歴の取得(再読み込み後の復元用)
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorResponse('invalid_chat_id', 400);

  try {
    if (!(await chatExists(id))) return errorResponse('chat_not_found', 404);

    const result = await query<MessageRow>(
      `SELECT id, chat_id, role, specialist_id, content, created_at
         FROM messages
        WHERE chat_id = $1
        ORDER BY created_at ASC, id ASC`,
      [id],
    );
    return NextResponse.json(
      { messages: result.rows },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('messages GET failed', error);
    return errorResponse('internal_error', 500);
  }
}

// メッセージの保存(送信した内容・AIの返答の両方に使う)
// body: { content: string, role?: 'user'|'assistant'|'system', specialist_id?: string|null }
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorResponse('invalid_chat_id', 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse('invalid_json', 400);
  }
  if (typeof body !== 'object' || body === null) {
    return errorResponse('invalid_body', 400);
  }
  const { content, role = 'user', specialist_id = null } = body as {
    content?: unknown;
    role?: unknown;
    specialist_id?: unknown;
  };

  if (typeof content !== 'string' || content.trim() === '') {
    return errorResponse('content_required', 400);
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    return errorResponse('content_too_long', 400);
  }
  if (typeof role !== 'string' || !ROLES.includes(role as Role)) {
    return errorResponse('invalid_role', 400);
  }
  if (
    specialist_id !== null &&
    (typeof specialist_id !== 'string' || !UUID_RE.test(specialist_id))
  ) {
    return errorResponse('invalid_specialist_id', 400);
  }

  try {
    if (!(await chatExists(id))) return errorResponse('chat_not_found', 404);

    const result = await query<MessageRow>(
      `INSERT INTO messages (chat_id, role, specialist_id, content)
       VALUES ($1, $2, $3, $4)
       RETURNING id, chat_id, role, specialist_id, content, created_at`,
      [id, role, specialist_id, content],
    );
    return NextResponse.json({ message: result.rows[0] }, { status: 201 });
  } catch (error) {
    // 存在しない専門AIのIDを指定した場合(外部キー違反)
    if ((error as { code?: string }).code === '23503') {
      return errorResponse('unknown_specialist', 400);
    }
    console.error('messages POST failed', error);
    return errorResponse('internal_error', 500);
  }
}
