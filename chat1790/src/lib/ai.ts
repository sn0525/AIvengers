/**
 * AI API を呼び出す部分（サーバ側だけで使う）。
 *
 * 役割：メッセージを受け取り、設定（.env.local）で選ばれたAIに送り、回答の文章を返す。
 * 失敗したときは AiError を投げる（種類と「画面に出す日本語の文」付き）。
 *
 * 【重要】APIキーはここ（サーバ）だけが環境変数から読む。ブラウザには一切渡さない（チケット#1784）。
 */
import type { ChatErrorCode, ChatMessage } from "./types";

export const API_KEY_PLACEHOLDER = "APIキー入力";

/** 画面に表示できる形のエラー */
export class AiError extends Error {
  code: ChatErrorCode;
  retryable: boolean; // 利用者が「再試行」してよいか
  status: number; // サーバが返すHTTPステータス

  constructor(code: ChatErrorCode, message: string, retryable: boolean, status: number) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.retryable = retryable;
    this.status = status;
  }
}

export interface AiConfig {
  provider: "openai_compatible" | "anthropic";
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxTokens: number;
}

export interface AiResult {
  text: string;
  latencyMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
}

type Env = Record<string, string | undefined>;

/** 環境変数（.env.local）から設定を読む。呼ぶたびに読むので、設定変更が反映しやすい */
export function readConfig(env: Env = process.env): AiConfig {
  const provider = env.AIVENGERS_PROVIDER === "anthropic" ? "anthropic" : "openai_compatible";
  return {
    provider,
    apiKey: (env.AIVENGERS_API_KEY ?? "").trim(),
    baseUrl: (env.AIVENGERS_BASE_URL ?? "https://api.deepseek.com/v1").trim().replace(/\/+$/, ""),
    model: (env.AIVENGERS_MODEL ?? "deepseek-chat").trim(),
    timeoutMs: Number(env.AIVENGERS_TIMEOUT_MS) > 0 ? Number(env.AIVENGERS_TIMEOUT_MS) : 30000,
    maxTokens: Number(env.AIVENGERS_MAX_TOKENS) > 0 ? Number(env.AIVENGERS_MAX_TOKENS) : 1500,
  };
}

/**
 * 同じ役割（user/assistant）が続く場合は1つにまとめ、先頭を user にそろえる。
 * Claude などは「user と assistant が交互」でないとエラーになるための対策。
 */
export function normalizeMessages(messages: ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) {
      last.content += "\n\n" + m.content;
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  while (out.length > 0 && out[0].role !== "user") out.shift();
  return out;
}

function isAbortError(e: unknown): boolean {
  return e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
}

function asNumberOrNull(v: unknown): number | null {
  return typeof v === "number" ? v : null;
}

/** AI APIに質問を送り、回答を返す */
export async function callAI(
  system: string,
  messages: ChatMessage[],
  cfg: AiConfig = readConfig(),
): Promise<AiResult> {
  // ① APIキーが未設定なら、AIに送る前に止める（無駄な通信とエラーを避ける）
  if (!cfg.apiKey || cfg.apiKey === API_KEY_PLACEHOLDER) {
    throw new AiError(
      "API_KEY_MISSING",
      "APIキーが設定されていません。.env.local の AIVENGERS_API_KEY（「APIキー入力」の場所）にAPIキーを入れて、サーバを再起動してください。",
      false,
      500,
    );
  }

  const msgs = normalizeMessages(messages);

  // ② 使うAIに合わせて、送り先・ヘッダ・本文の形を決める
  let url: string;
  let headers: Record<string, string>;
  let body: unknown;
  if (cfg.provider === "anthropic") {
    url = `${cfg.baseUrl}/v1/messages`;
    headers = { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" };
    body = { model: cfg.model, max_tokens: cfg.maxTokens, system, messages: msgs };
  } else {
    url = `${cfg.baseUrl}/chat/completions`;
    headers = { Authorization: `Bearer ${cfg.apiKey}` };
    body = {
      model: cfg.model,
      max_tokens: cfg.maxTokens,
      messages: [{ role: "system", content: system }, ...msgs],
    };
  }

  // ③ 送信。一定時間（timeoutMs）で応答がなければ中断する
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  let data: unknown;
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (e) {
      if (isAbortError(e)) {
        throw new AiError("AI_TIMEOUT", "AIの応答に時間がかかりすぎています。もう一度お試しください。", true, 504);
      }
      throw new AiError("AI_API_ERROR", "AI APIに接続できませんでした。通信環境と接続先の設定（BASE_URL）を確認してください。", true, 502);
    }

    // ④ HTTPエラーを分類する（原因によって利用者がとれる行動が違う）
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new AiError("AI_AUTH_ERROR", `APIキーが正しくないか、権限がありません（${res.status}）。APIキーを確認してください。`, false, 502);
      }
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 200);
      } catch {
        /* 本文が読めなくても続行 */
      }
      const retryable = res.status === 429 || res.status >= 500;
      const reason = res.status === 429 ? "利用回数の上限に達しています" : "AI APIがエラーを返しました";
      throw new AiError("AI_API_ERROR", `${reason}（${res.status}）。${retryable ? "しばらくしてからもう一度お試しください。" : "設定（モデル名など）を確認してください。"}${detail ? ` 詳細: ${detail}` : ""}`, retryable, 502);
    }

    try {
      data = await res.json();
    } catch (e) {
      if (isAbortError(e)) {
        throw new AiError("AI_TIMEOUT", "AIの応答に時間がかかりすぎています。もう一度お試しください。", true, 504);
      }
      throw new AiError("AI_API_ERROR", "AI APIの応答を読み取れませんでした。", true, 502);
    }
  } finally {
    clearTimeout(timer);
  }

  // ⑤ 返ってきたJSONから、回答の文章と使用量を取り出す
  let text: string | null = null;
  let promptTokens: number | null = null;
  let completionTokens: number | null = null;
  const d = data as Record<string, any> | null;
  if (cfg.provider === "anthropic") {
    const blocks: unknown = d?.content;
    if (Array.isArray(blocks)) {
      text = blocks
        .filter((b: any) => b?.type === "text" && typeof b.text === "string")
        .map((b: any) => b.text as string)
        .join("");
    }
    promptTokens = asNumberOrNull(d?.usage?.input_tokens);
    completionTokens = asNumberOrNull(d?.usage?.output_tokens);
  } else {
    const content = d?.choices?.[0]?.message?.content;
    if (typeof content === "string") text = content;
    promptTokens = asNumberOrNull(d?.usage?.prompt_tokens);
    completionTokens = asNumberOrNull(d?.usage?.completion_tokens);
  }

  if (text === null) {
    throw new AiError("AI_API_ERROR", "AI APIの応答の形式が想定と違います。接続先（BASE_URL）とモデル名の設定を確認してください。", false, 502);
  }
  if (text.trim() === "") {
    throw new AiError("AI_API_ERROR", "AIの回答が空でした。もう一度お試しください。", true, 502);
  }

  return { text, latencyMs: Date.now() - startedAt, promptTokens, completionTokens };
}
