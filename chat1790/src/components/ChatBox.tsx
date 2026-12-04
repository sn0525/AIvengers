"use client";

/**
 * チャット画面（ブラウザ側）。
 *
 * 処理の流れ：
 *   ① 利用者が入力欄に質問を書き、送信ボタン（または Enter）を押す          → handleSend
 *   ② 入力を検査し、会話の一覧に「あなたの質問」を追加して、入力欄を空にする
 *   ③ サーバ（POST /api/chat）に会話の履歴を送る。待っている間は「生成中…」を表示 → requestAnswer
 *   ④-a 成功：AIの回答を会話の一覧に追加して表示する
 *   ④-b 失敗：理由を日本語で表示し、再試行できる場合は「再試行」ボタンを出す
 *
 * APIキーはここには出てこない（サーバだけが持つ）。
 */
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { LIMITS } from "@/lib/types";
import type { ChatErrorBody, ChatMessage, ChatSuccessBody } from "@/lib/types";

type UiMessage = ChatMessage & { id: number };
type UiError = { message: string; retryable: boolean };

export default function ChatBox() {
  const [messages, setMessages] = useState<UiMessage[]>([]); // 会話の一覧
  const [input, setInput] = useState(""); // 入力欄の文字
  const [loading, setLoading] = useState(false); // AIの回答待ちか
  const [error, setError] = useState<UiError | null>(null); // 表示中のエラー
  const [usage, setUsage] = useState<ChatSuccessBody["usage"] | null>(null);

  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  // 二重送信を防ぐための印。state は反映が少し遅れるので、ref でも持つ
  const busyRef = useRef(false);

  // 会話が増えたら、いちばん下までスクロールする
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [messages, loading, error]);

  /** ③ サーバに履歴を送り、回答（または失敗）を画面に反映する */
  async function requestAnswer(history: UiMessage[]) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);

    // 一定時間たっても返ってこなければ、画面側から待つのをやめる
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LIMITS.clientTimeoutMs);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.slice(-LIMITS.maxMessages).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      });

      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        data = null; // JSONでない応答（サーバの異常など）
      }

      // ④-b サーバがエラーを返した
      if (!res.ok) {
        const e = (data as Partial<ChatErrorBody> | null)?.error;
        setError({
          message: e?.message ?? `サーバでエラーが発生しました（${res.status}）。もう一度お試しください。`,
          retryable: e?.retryable ?? true,
        });
        return;
      }

      // ④-a 成功。形式が想定どおりか確認してから表示する
      const ok = data as Partial<ChatSuccessBody> | null;
      if (!ok || typeof ok.reply !== "string") {
        setError({ message: "サーバから想定外の応答が返りました。もう一度お試しください。", retryable: true });
        return;
      }
      const reply = ok.reply;
      setMessages((prev) => [...prev, { id: nextId.current++, role: "assistant", content: reply }]);
      setUsage(ok.usage ?? null);
    } catch (e) {
      // サーバにたどり着けなかった（通信切断・タイムアウトなど）
      const aborted = e instanceof DOMException && e.name === "AbortError";
      setError({
        message: aborted
          ? "応答に時間がかかりすぎています。もう一度お試しください。"
          : "ネットワークに接続できません。通信環境を確認して、もう一度お試しください。",
        retryable: true,
      });
    } finally {
      clearTimeout(timer);
      busyRef.current = false;
      setLoading(false);
    }
  }

  /** ①② 送信ボタン／Enter が押されたとき */
  function handleSend() {
    const text = input.trim();
    if (text === "" || busyRef.current) return;
    if (text.length > LIMITS.maxChars) {
      setError({ message: `質問は${LIMITS.maxChars}文字以内にしてください。`, retryable: false });
      return; // 入力欄はそのまま残す（直せるように）
    }
    const next: UiMessage[] = [...messages, { id: nextId.current++, role: "user", content: text }];
    setMessages(next);
    setInput("");
    void requestAnswer(next);
  }

  /** 失敗したときの「再試行」。質問は会話の一覧に残っているので、同じ履歴をもう一度送る */
  function handleRetry() {
    void requestAnswer(messages);
  }

  /** Enterで送信、Shift+Enterで改行。日本語入力の変換確定のEnterでは送信しない */
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  }

  const canSend = input.trim() !== "" && !loading;

  return (
    <section className="chat" aria-label="AIチャット">
      <div className="log" role="log" aria-live="polite">
        {messages.length === 0 && !loading && (
          <p className="hint">質問を入力して、送信ボタンを押してください。</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            <div className="who">{m.role === "user" ? "あなた" : "AI"}</div>
            <div className="text">{m.content}</div>
          </div>
        ))}
        {loading && (
          <div className="bubble assistant pending" aria-busy="true">
            <div className="who">AI</div>
            <div className="text">生成中…</div>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            <div>⚠ {error.message}</div>
            {error.retryable && (
              <button type="button" onClick={handleRetry} disabled={loading}>
                再試行
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="composer">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="質問を入力（Enterで送信／Shift+Enterで改行）"
          rows={2}
          aria-label="質問の入力欄"
        />
        <button type="button" className="send" onClick={handleSend} disabled={!canSend}>
          送信
        </button>
      </div>
      <div className="meta">
        <span className={input.length > LIMITS.maxChars ? "over" : ""}>
          {input.length}/{LIMITS.maxChars}
        </span>
        {usage && (
          <span>
            応答時間 {usage.latencyMs}ms
            {usage.promptTokens !== null && usage.completionTokens !== null
              ? ` ／ トークン 入力${usage.promptTokens} 出力${usage.completionTokens}`
              : ""}
          </span>
        )}
      </div>
    </section>
  );
}
