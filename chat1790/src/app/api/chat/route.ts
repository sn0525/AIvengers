/**
 * POST /api/chat ― 画面から質問を受け取り、AIの回答を返すサーバ側の入口。
 *
 * 処理の流れ：
 *   ① リクエスト本文（JSON）を読む
 *   ② 中身を検査する（空・長すぎ・形式違いは AI に送らず、すぐエラーを返す）
 *   ③ AI に問い合わせる（src/lib/ai.ts の callAI）
 *   ④ 成功なら { reply, usage }、失敗なら { error: { code, message, retryable } } を返す
 */
import { AiError, callAI } from "@/lib/ai";
import { LIMITS } from "@/lib/types";
import type { ChatErrorBody, ChatErrorCode, ChatMessage, ChatSuccessBody } from "@/lib/types";

export const runtime = "nodejs"; // APIキーを読むため、サーバ側（Node.js）で動かす
export const dynamic = "force-dynamic"; // 回答はキャッシュしない

/** AIへの基本の指示。専門AIの切り替え（#1791）を作るときは、ここを差し替える */
const SYSTEM_PROMPT =
  "あなたは、開発経験の浅い学習者を支援するアシスタントです。専門用語は短く補足しながら、日本語で分かりやすく答えてください。";

function errorResponse(code: ChatErrorCode, message: string, status: number, retryable: boolean): Response {
  const body: ChatErrorBody = { error: { code, message, retryable } };
  return Response.json(body, { status });
}

/** リクエストの中身を検査する。問題があれば日本語のメッセージ（文字列）を返す */
function validate(raw: unknown): { messages: ChatMessage[] } | { problem: string } {
  const list = (raw as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(list) || list.length === 0) {
    return { problem: "質問を入力してください。" };
  }
  if (list.length > LIMITS.maxMessages) {
    return { problem: `会話が長すぎます（${LIMITS.maxMessages}件まで）。新しい会話を始めてください。` };
  }
  const messages: ChatMessage[] = [];
  for (const m of list) {
    const role = (m as { role?: unknown } | null)?.role;
    const content = (m as { content?: unknown } | null)?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
      return { problem: "リクエストの形式が正しくありません。" };
    }
    const text = content.trim();
    if (text === "") return { problem: "質問を入力してください。" };
    if (text.length > LIMITS.maxChars) {
      return { problem: `質問は${LIMITS.maxChars}文字以内にしてください。` };
    }
    messages.push({ role, content: text });
  }
  if (messages[messages.length - 1].role !== "user") {
    return { problem: "リクエストの形式が正しくありません。" };
  }
  return { messages };
}

export async function POST(req: Request): Promise<Response> {
  // ① 本文を読む
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return errorResponse("INVALID_INPUT", "リクエストの形式が正しくありません。", 400, false);
  }

  // ② 検査する
  const checked = validate(raw);
  if ("problem" in checked) {
    return errorResponse("INVALID_INPUT", checked.problem, 400, false);
  }

  // ③ AIに問い合わせる（AIに渡すのは直近の会話だけ）
  try {
    const result = await callAI(SYSTEM_PROMPT, checked.messages.slice(-LIMITS.historyForAi));
    // ④ 成功
    const body: ChatSuccessBody = {
      reply: result.text,
      usage: {
        latencyMs: result.latencyMs,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      },
    };
    return Response.json(body);
  } catch (e) {
    if (e instanceof AiError) {
      console.error(`[api/chat] ${e.code}: ${e.message}`); // サーバのログには残す（APIキーは含まれない）
      return errorResponse(e.code, e.message, e.status, e.retryable);
    }
    console.error("[api/chat] 想定外のエラー", e);
    return errorResponse("AI_API_ERROR", "サーバ内でエラーが発生しました。もう一度お試しください。", 500, true);
  }
}
