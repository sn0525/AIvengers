import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/chat/route";
import { LIMITS } from "../src/lib/types";
import { startMock } from "./helpers";
import type { Mock } from "./helpers";

let mock: Mock;
before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });
beforeEach(() => {
  mock.mode = "ok"; mock.hits = 0;
  process.env.AIVENGERS_API_KEY = "testkey";
  process.env.AIVENGERS_PROVIDER = "openai_compatible";
  process.env.AIVENGERS_BASE_URL = mock.baseUrl;
  process.env.AIVENGERS_MODEL = "m";
  process.env.AIVENGERS_TIMEOUT_MS = "5000";
});

const call = (body: unknown, raw = false) =>
  POST(new Request("http://localhost/api/chat", { method: "POST", body: raw ? (body as string) : JSON.stringify(body) }));
const user = (content: string) => ({ role: "user", content });

test("正常: 質問を送ると回答が返る", async () => {
  const res = await call({ messages: [user("要件を整理したい")] });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.match(j.reply, /^回答:要件を整理したい/);
  assert.equal(j.usage.promptTokens, 12);
});

test("会話の履歴はAIに渡され、直近 historyForAi 件に絞られる", async () => {
  const msgs = [];
  for (let i = 0; i < 6; i++) { msgs.push(user(`q${i}`)); msgs.push({ role: "assistant", content: `a${i}` }); }
  msgs.push(user("最後"));
  const res = await call({ messages: msgs });
  assert.equal(res.status, 200);
  const sent = mock.lastBody.messages.filter((m: any) => m.role !== "system");
  assert.ok(sent.length <= LIMITS.historyForAi);
  assert.equal(sent.at(-1).content, "最後");
});

test("不正な入力はAIに送らず400を返す", async () => {
  const cases: [string, unknown, boolean?][] = [
    ["JSONでない", "{broken", true],
    ["messagesなし", {}],
    ["空配列", { messages: [] }],
    ["空の質問", { messages: [user("   ")] }],
    ["長すぎる質問", { messages: [user("あ".repeat(LIMITS.maxChars + 1))] }],
    ["roleが不正", { messages: [{ role: "system", content: "x" }] }],
    ["contentが文字列でない", { messages: [{ role: "user", content: 1 }] }],
    ["最後がassistant", { messages: [user("a"), { role: "assistant", content: "b" }] }],
    ["件数オーバー", { messages: Array.from({ length: LIMITS.maxMessages + 1 }, () => user("a")) }],
  ];
  for (const [name, body, raw] of cases) {
    const res = await call(body, raw);
    assert.equal(res.status, 400, name);
    const j = await res.json();
    assert.equal(j.error.code, "INVALID_INPUT", name);
    assert.equal(j.error.retryable, false, name);
    assert.ok(j.error.message.length > 0, name);
  }
  assert.equal(mock.hits, 0);
});

test("ちょうど上限の長さの質問は通る", async () => {
  const res = await call({ messages: [user("あ".repeat(LIMITS.maxChars))] });
  assert.equal(res.status, 200);
});

test("APIキー未設定は500・メッセージに設定場所を示す", async () => {
  process.env.AIVENGERS_API_KEY = "APIキー入力";
  const res = await call({ messages: [user("a")] });
  assert.equal(res.status, 500);
  const j = await res.json();
  assert.equal(j.error.code, "API_KEY_MISSING"); assert.match(j.error.message, /\.env\.local/);
});

test("AI側のエラーが、種類ごとに適切なステータス・再試行可否で返る", async () => {
  const table: [typeof mock.mode, number, string, boolean][] = [
    ["401", 502, "AI_AUTH_ERROR", false],
    ["429", 502, "AI_API_ERROR", true],
    ["500", 502, "AI_API_ERROR", true],
  ];
  for (const [mode, status, code, retryable] of table) {
    mock.mode = mode;
    const res = await call({ messages: [user("a")] });
    assert.equal(res.status, status, mode);
    const j = await res.json();
    assert.equal(j.error.code, code, mode); assert.equal(j.error.retryable, retryable, mode);
  }
});

test("タイムアウトは504", async () => {
  mock.mode = "slow"; process.env.AIVENGERS_TIMEOUT_MS = "200";
  const res = await call({ messages: [user("a")] });
  assert.equal(res.status, 504);
  assert.equal((await res.json()).error.code, "AI_TIMEOUT");
});

test("エラー応答にも成功応答にもAPIキーが含まれない", async () => {
  const ok = await (await call({ messages: [user("a")] })).text();
  mock.mode = "401";
  const ng = await (await call({ messages: [user("a")] })).text();
  assert.ok(!ok.includes("testkey") && !ng.includes("testkey"));
});
