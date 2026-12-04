import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { AiError, callAI, normalizeMessages, readConfig } from "../src/lib/ai";
import type { AiConfig } from "../src/lib/ai";
import { startMock } from "./helpers";
import type { Mock } from "./helpers";

let mock: Mock;
const cfg = (over: Partial<AiConfig> = {}): AiConfig => ({
  provider: "openai_compatible", apiKey: "testkey", baseUrl: mock.baseUrl, model: "m", timeoutMs: 5000, maxTokens: 100, ...over,
});
const q = [{ role: "user" as const, content: "こんにちは" }];

async function code(p: Promise<unknown>): Promise<AiError> {
  try { await p; } catch (e) { assert.ok(e instanceof AiError, "AiErrorであること"); return e; }
  assert.fail("エラーになるはずが成功した");
}

before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });
beforeEach(() => { mock.mode = "ok"; mock.hits = 0; });

test("normalizeMessages: 同じroleは結合し、先頭はuserにそろえる", () => {
  const r = normalizeMessages([
    { role: "assistant", content: "a" }, { role: "user", content: "u1" },
    { role: "user", content: "u2" }, { role: "assistant", content: "b" },
  ]);
  assert.deepEqual(r.map((m) => m.role), ["user", "assistant"]);
  assert.match(r[0].content, /u1[\s\S]*u2/);
  assert.deepEqual(normalizeMessages([]), []);
});

test("normalizeMessages: 元の配列を書き換えない", () => {
  const src = [{ role: "user" as const, content: "a" }, { role: "user" as const, content: "b" }];
  normalizeMessages(src);
  assert.equal(src[0].content, "a");
});

test("readConfig: 既定値・上書き・不正な数値", () => {
  const d = readConfig({});
  assert.equal(d.provider, "openai_compatible"); assert.equal(d.timeoutMs, 30000); assert.equal(d.maxTokens, 1500);
  const c = readConfig({ AIVENGERS_PROVIDER: "anthropic", AIVENGERS_BASE_URL: "https://x.test/", AIVENGERS_TIMEOUT_MS: "abc", AIVENGERS_API_KEY: " k " });
  assert.equal(c.provider, "anthropic"); assert.equal(c.baseUrl, "https://x.test"); assert.equal(c.timeoutMs, 30000); assert.equal(c.apiKey, "k");
});

test("成功: 回答・応答時間・トークン量を返し、キーはヘッダで送る", async () => {
  const r = await callAI("sys", q, cfg());
  assert.match(r.text, /^回答:こんにちは/);
  assert.equal(r.promptTokens, 12); assert.equal(r.completionTokens, 7);
  assert.ok(r.latencyMs >= 0);
  assert.equal(mock.lastHeaders.authorization, "Bearer testkey");
  assert.equal(mock.lastBody.messages[0].role, "system");
  assert.equal(mock.lastBody.model, "m");
});

test("成功(Claude形式): x-api-key・systemは別項目・役割は交互", async () => {
  const r = await callAI("sys", [{ role: "user", content: "a" }, { role: "user", content: "b" }, { role: "assistant", content: "c" }, { role: "user", content: "d" }], cfg({ provider: "anthropic" }));
  assert.match(r.text, /roles=user,assistant,user/);
  assert.equal(mock.lastHeaders["x-api-key"], "testkey");
  assert.equal(mock.lastBody.system, "sys");
  assert.equal(r.promptTokens, 5);
});

test("APIキー未設定・プレースホルダは、AIに送らずエラー", async () => {
  for (const apiKey of ["", "APIキー入力"]) {
    const e = await code(callAI("s", q, cfg({ apiKey })));
    assert.equal(e.code, "API_KEY_MISSING"); assert.equal(e.retryable, false); assert.match(e.message, /APIキー入力/);
  }
  assert.equal(mock.hits, 0);
});

test("401/403: 認証エラー（再試行不可）", async () => {
  for (const m of ["401", "403"] as const) {
    mock.mode = m;
    const e = await code(callAI("s", q, cfg()));
    assert.equal(e.code, "AI_AUTH_ERROR"); assert.equal(e.retryable, false);
  }
});

test("429/5xx: 再試行できるAPIエラー。自動では再試行しない", async () => {
  for (const m of ["429", "500"] as const) {
    mock.mode = m; mock.hits = 0;
    const e = await code(callAI("s", q, cfg()));
    assert.equal(e.code, "AI_API_ERROR"); assert.equal(e.retryable, true); assert.equal(mock.hits, 1);
  }
});

test("その他の4xx: 再試行不可（設定の誤り）", async () => {
  mock.mode = "400";
  const e = await code(callAI("s", q, cfg()));
  assert.equal(e.code, "AI_API_ERROR"); assert.equal(e.retryable, false);
});

test("タイムアウト: AI_TIMEOUT（再試行可）", async () => {
  mock.mode = "slow";
  const e = await code(callAI("s", q, cfg({ timeoutMs: 200 })));
  assert.equal(e.code, "AI_TIMEOUT"); assert.equal(e.retryable, true); assert.equal(e.status, 504);
});

test("接続できない: AI_API_ERROR（再試行可）", async () => {
  const e = await code(callAI("s", q, cfg({ baseUrl: "http://127.0.0.1:1" })));
  assert.equal(e.code, "AI_API_ERROR"); assert.equal(e.retryable, true); assert.match(e.message, /接続/);
});

test("応答の形式が想定外・JSONでない・空の回答", async () => {
  mock.mode = "badjson";
  let e = await code(callAI("s", q, cfg()));
  assert.equal(e.code, "AI_API_ERROR"); assert.equal(e.retryable, false);
  mock.mode = "nojson";
  e = await code(callAI("s", q, cfg()));
  assert.equal(e.code, "AI_API_ERROR");
  mock.mode = "empty";
  e = await code(callAI("s", q, cfg()));
  assert.equal(e.code, "AI_API_ERROR"); assert.equal(e.retryable, true);
});
