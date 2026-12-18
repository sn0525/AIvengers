import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { AiError, chatCompletion } from '@/lib/ai/client';
import { initializeStoredApiKey } from '@/lib/ai/api-key-store';
import type { ChatMessage } from '@/lib/ai/types';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CONTENT_LENGTH = 20_000;
// AIに渡す履歴の件数(多いほどAPI費用が増える)
const HISTORY_LIMIT = 20;

type Ctx = { params: Promise<{ id: string }> };

type MessageRow = {
  id: string;
  chat_id: string;
  role: 'user' | 'assistant' | 'system';
  specialist_id: string | null;
  content: string;
  created_at: string;
};

type SpecialistRow = {
  id: string;
  system_prompt: string | null;
  personality: string | null;
};

function errorResponse(code: string, status: number, extra: object = {}) {
  return NextResponse.json({ error: code, ...extra }, { status });
}

// AI_MOCK=1 のときは外部AIを呼ばず、固定の返答を返す(費用ゼロで保存・復元だけ試す用)
async function generateReply(messages: ChatMessage[]): Promise<string> {
  if (process.env.AI_MOCK === '1') {
    return '(ダミー返答)AI_MOCK=1 のため、外部AIは呼び出していません。';
  }
  const result = await chatCompletion(messages);
  return result.text;
}

// 送信 → 保存 → AI返答 → 返答も保存
// body: { content: string, specialist_code?: string }  例: { "content": "...", "specialist_code": "pm" }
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
  const { content, specialist_code } = body as {
    content?: unknown;
    specialist_code?: unknown;
  };

  if (typeof content !== 'string' || content.trim() === '') {
    return errorResponse('content_required', 400);
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    return errorResponse('content_too_long', 400);
  }
  if (
    specialist_code !== undefined &&
    specialist_code !== null &&
    typeof specialist_code !== 'string'
  ) {
    return errorResponse('invalid_specialist_code', 400);
  }

  // 1. チャットと専門AIの確認
  let specialist: SpecialistRow | null = null;
  try {
    const chat = await query(
      'SELECT 1 FROM chats WHERE id = $1 AND deleted_at IS NULL',
      [id],
    );
    if ((chat.rowCount ?? 0) === 0) return errorResponse('chat_not_found', 404);

    if (typeof specialist_code === 'string' && specialist_code !== '') {
      const found = await query<SpecialistRow>(
        `SELECT id, system_prompt, personality
           FROM specialists
          WHERE code = $1 AND is_active = true`,
        [specialist_code],
      );
      if (found.rows.length === 0) {
        return errorResponse('unknown_specialist', 400);
      }
      specialist = found.rows[0];
    }
  } catch (error) {
    console.error('send: lookup failed', error);
    return errorResponse('internal_error', 500);
  }

  // 2. 質問を先に保存(AIが失敗しても質問は残る)
  let userMessage: MessageRow;
  try {
    const inserted = await query<MessageRow>(
      `INSERT INTO messages (chat_id, role, content)
       VALUES ($1, 'user', $2)
       RETURNING id, chat_id, role, specialist_id, content, created_at`,
      [id, content],
    );
    userMessage = inserted.rows[0];
  } catch (error) {
    console.error('send: saving user message failed', error);
    return errorResponse('internal_error', 500);
  }

  // 3. AIに送る内容を組み立てて呼び出す
  let replyText: string;
  try {
    const history = await query<Pick<MessageRow, 'role' | 'content'>>(
      `SELECT role, content FROM (
         SELECT role, content, created_at, id
           FROM messages
          WHERE chat_id = $1 AND role IN ('user', 'assistant')
          ORDER BY created_at DESC, id DESC
          LIMIT $2
       ) recent
       ORDER BY created_at ASC, id ASC`,
      [id, HISTORY_LIMIT],
    );

    const messages: ChatMessage[] = [];
    const systemText = [specialist?.system_prompt, specialist?.personality]
      .filter((s): s is string => Boolean(s && s.trim()))
      .join('\n\n');
    if (systemText) messages.push({ role: 'system', content: systemText });
    for (const m of history.rows) {
      messages.push({ role: m.role, content: m.content });
    }

    replyText = await (async () => {
      await initializeStoredApiKey();
      return generateReply(messages);
    })();
  } catch (error) {
    // 質問は保存済み。AI側の失敗内容を返す
    if (error instanceof AiError) {
      return errorResponse(error.code, error.httpStatus, {
        message: error.message,
        retryable: error.retryable,
        user_message: userMessage,
      });
    }
    console.error('send: AI call failed', error);
    return errorResponse('internal_error', 500, { user_message: userMessage });
  }

  // 4. 返答を保存
  try {
    const inserted = await query<MessageRow>(
      `INSERT INTO messages (chat_id, role, specialist_id, content)
       VALUES ($1, 'assistant', $2, $3)
       RETURNING id, chat_id, role, specialist_id, content, created_at`,
      [id, specialist?.id ?? null, replyText],
    );
    return NextResponse.json(
      { user_message: userMessage, assistant_message: inserted.rows[0] },
      { status: 201 },
    );
  } catch (error) {
    console.error('send: saving assistant message failed', error);
    return errorResponse('internal_error', 500, { user_message: userMessage });
  }
}
