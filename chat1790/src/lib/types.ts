/**
 * 画面（ブラウザ）とサーバ（API Route）で共有する型と上限値。
 * 「何を送り、何が返るか」の約束事をここに1か所でまとめている。
 */

export type ChatRole = "user" | "assistant";

/** 会話の1件分 */
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** 画面 → サーバ：POST /api/chat のリクエスト本体 */
export interface ChatRequestBody {
  messages: ChatMessage[]; // 会話の履歴。最後の1件は必ず利用者の質問
}

/** サーバ → 画面：成功時 */
export interface ChatSuccessBody {
  reply: string; // AIの回答
  usage: {
    latencyMs: number; // AIが答えるまでにかかった時間
    promptTokens: number | null;
    completionTokens: number | null;
  };
}

/** エラーの種類（画面に出すメッセージを決める手がかり） */
export type ChatErrorCode =
  | "INVALID_INPUT" // 入力が不正（空・長すぎるなど）
  | "API_KEY_MISSING" // APIキーが未設定
  | "AI_AUTH_ERROR" // APIキーが拒否された（401/403）
  | "AI_TIMEOUT" // AIの応答が間に合わなかった
  | "AI_API_ERROR"; // AI API側のエラー・接続失敗・想定外の応答

/** サーバ → 画面：失敗時 */
export interface ChatErrorBody {
  error: {
    code: ChatErrorCode;
    message: string; // そのまま画面に表示してよい日本語の文
    retryable: boolean; // 「再試行」ボタンを出してよいか
  };
}

/** 画面とサーバで同じ値を使う上限 */
export const LIMITS = {
  maxChars: 4000, // 1回の質問の最大文字数
  maxMessages: 20, // 1回のリクエストで送る会話の最大件数
  historyForAi: 10, // AIに渡す直近の会話件数
  clientTimeoutMs: 45000, // 画面側が待つ上限（サーバ側の上限より長くする）
} as const;
