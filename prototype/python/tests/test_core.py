# -*- coding: utf-8 -*-
"""APIキー・実APIが不要な自動テスト（モックAIをテスト内で起動）。
実行: python -m unittest discover -s tests   （prototype/python で実行）"""
import json, os, sys, tempfile, threading, time, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config, ai_client, server


class Mock(BaseHTTPRequestHandler):
    mode = "ok"      # ok / 401 / 429 / 500 / slow / badjson
    hits = 0

    def do_POST(self):
        type(self).hits += 1
        n = int(self.headers.get("Content-Length", 0)); body = json.loads(self.rfile.read(n) or b"{}")
        m = type(self).mode
        if m in ("401", "429", "500"):
            self.send_response(int(m)); self.end_headers(); self.wfile.write(b'{"error":"x"}'); return
        if m == "slow":
            time.sleep(1.0)
        if m == "badjson":
            out = {"unexpected": True}
        elif self.path.endswith("/v1/messages"):
            out = {"content": [{"type": "text", "text": "roles=" + ",".join(x["role"] for x in body["messages"])}],
                   "usage": {"input_tokens": 5, "output_tokens": 3}}
        else:
            last = body["messages"][-1]["content"]
            out = {"choices": [{"message": {"content": "回答:" + last[:20] + "|" + body["messages"][0]["content"][:6000]}}],
                   "usage": {"prompt_tokens": 12, "completion_tokens": 7}}
        d = json.dumps(out).encode()
        try:
            self.send_response(200); self.send_header("Content-Length", str(len(d))); self.end_headers(); self.wfile.write(d)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def log_message(self, *a): pass


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), Mock)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.tmp = tempfile.mkdtemp()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        Mock.mode, Mock.hits = "ok", 0
        config.PROVIDER, config.API_KEY, config.MODEL = "openai_compatible", "testkey", "m"
        config.BASE_URL = "http://127.0.0.1:%d" % self.srv.server_port
        config.TIMEOUT_SEC, config.RETRY = 5, 1
        config.DB_PATH = os.path.join(self.tmp, "t_%d.db" % time.time_ns())
        server.init_db()


class TestNormalize(unittest.TestCase):
    def test_merge_and_leading_assistant(self):
        r = ai_client._normalize([{"role": "assistant", "content": "a"}, {"role": "user", "content": "u1"},
                                  {"role": "user", "content": "u2"}, {"role": "assistant", "content": "b"}])
        self.assertEqual([x["role"] for x in r], ["user", "assistant"])
        self.assertIn("u1", r[0]["content"]); self.assertIn("u2", r[0]["content"])

    def test_empty(self):
        self.assertEqual(ai_client._normalize([]), [])


class TestAiClient(Base):
    def test_ok_with_usage(self):
        r = ai_client.chat("sys", [{"role": "user", "content": "hi"}])
        self.assertTrue(r["text"].startswith("回答:hi"))
        self.assertEqual((r["prompt_tokens"], r["completion_tokens"]), (12, 7))
        self.assertGreaterEqual(r["latency_ms"], 0)

    def test_key_missing(self):
        config.API_KEY = "APIキー入力"
        with self.assertRaises(ai_client.AiError) as c:
            ai_client.chat("s", [{"role": "user", "content": "x"}])
        self.assertEqual(c.exception.code, "API_KEY_MISSING"); self.assertFalse(c.exception.retryable)
        self.assertEqual(Mock.hits, 0)

    def test_auth_error(self):
        Mock.mode = "401"
        with self.assertRaises(ai_client.AiError) as c:
            ai_client.chat("s", [{"role": "user", "content": "x"}])
        self.assertEqual(c.exception.code, "AI_AUTH_ERROR"); self.assertFalse(c.exception.retryable)

    def test_429_and_5xx_not_auto_retried(self):
        for mode in ("429", "500"):
            Mock.mode, Mock.hits = mode, 0
            with self.assertRaises(ai_client.AiError) as c:
                ai_client.chat("s", [{"role": "user", "content": "x"}])
            self.assertEqual(c.exception.code, "AI_API_ERROR"); self.assertTrue(c.exception.retryable)
            self.assertEqual(Mock.hits, 1, "429/5xxは自動再試行しない仕様")

    def test_timeout_is_retried(self):
        Mock.mode = "slow"; config.TIMEOUT_SEC = 0.3; config.RETRY = 1
        with self.assertRaises(ai_client.AiError) as c:
            ai_client.chat("s", [{"role": "user", "content": "x"}])
        self.assertEqual(c.exception.code, "AI_TIMEOUT")
        self.assertEqual(Mock.hits, 2, "タイムアウトのみ RETRY 回だけ再試行する")

    def test_bad_response_format(self):
        Mock.mode = "badjson"
        with self.assertRaises(ai_client.AiError) as c:
            ai_client.chat("s", [{"role": "user", "content": "x"}])
        self.assertEqual(c.exception.code, "AI_API_ERROR"); self.assertFalse(c.exception.retryable)

    def test_anthropic_roles_alternate(self):
        config.PROVIDER = "anthropic"
        r = ai_client.chat("s", [{"role": "user", "content": "a"}, {"role": "user", "content": "b"},
                                 {"role": "assistant", "content": "c"}, {"role": "user", "content": "d"}])
        self.assertEqual(r["text"], "roles=user,assistant,user")


class TestDbAndApi(Base):
    def test_init_db_creates_and_seeds_once(self):
        c = server.db()
        tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        for t in ("users", "projects", "experts", "chats", "messages", "artifacts", "shared_context", "phase_status", "event_logs"):
            self.assertIn(t, tables)
        self.assertEqual(c.execute("SELECT COUNT(*) FROM experts").fetchone()[0], 5)
        self.assertEqual(c.execute("SELECT COUNT(*) FROM phase_status").fetchone()[0], 6)
        c.close()
        server.init_db()  # 2回目でも重複しない
        c = server.db()
        self.assertEqual(c.execute("SELECT COUNT(*) FROM experts").fetchone()[0], 5)
        self.assertEqual(c.execute("SELECT COUNT(*) FROM phase_status").fetchone()[0], 6)
        c.close()

    def _chat(self):
        return server.handle("POST", "/api/chats", {}, {})["chatId"]

    def test_chat_flow_and_history(self):
        cid = self._chat()
        r = server.api_chat({"chatId": cid, "expertId": 2, "message": "要件を整理したい"})
        self.assertIn("回答:", r["reply"]); self.assertIsNone(r["warning"]); self.assertEqual(r["usage"]["promptTokens"], 12)
        h = server.handle("GET", "/api/chats/%d" % cid, {}, {})
        self.assertEqual(len(h["messages"]), 2); self.assertEqual(h["chat"]["title"], "要件を整理したい")

    def test_validation(self):
        cid = self._chat()
        with self.assertRaises(server.ApiError) as c:
            server.api_chat({"chatId": cid, "expertId": 1, "message": "  "})
        self.assertEqual(c.exception.code, "INVALID_INPUT")
        with self.assertRaises(server.ApiError) as c:
            server.api_chat({"chatId": cid, "expertId": 1, "message": "a" * (config.MAX_MESSAGE_CHARS + 1)})
        self.assertEqual(c.exception.code, "INVALID_INPUT")
        with self.assertRaises(server.ApiError) as c:
            server.api_chat({"chatId": 9999, "expertId": 1, "message": "a"})
        self.assertEqual(c.exception.code, "NOT_FOUND")

    def test_phase_skip_warning_and_ignore(self):
        cid = self._chat()
        r = server.api_chat({"chatId": cid, "expertId": 2, "message": "ログインのコードを書いて"})
        self.assertEqual(r["warning"]["type"], "PHASE_SKIP"); self.assertIsNone(r["reply"]); self.assertEqual(Mock.hits, 0)
        r = server.api_chat({"chatId": cid, "expertId": 2, "message": "ログインのコードを書いて", "ignoreWarning": True})
        self.assertIsNotNone(r["reply"])
        csv_text = server.handle("GET", "/api/logs.csv", {}, {})[1]
        self.assertIn("warning_shown", csv_text); self.assertIn("warning_ignored", csv_text)

    def test_no_warning_after_design_done(self):
        cid = self._chat()
        server.handle("PUT", "/api/phases/design", {}, {"status": "done"})
        r = server.api_chat({"chatId": cid, "expertId": 2, "message": "コードを書いて"})
        self.assertIsNone(r["warning"])

    def test_shared_context_reaches_other_expert(self):
        cid = self._chat()
        server.handle("POST", "/api/context", {}, {"kind": "decision", "content": "DBはPostgreSQL"})
        r = server.api_chat({"chatId": cid, "expertId": 4, "message": "テーブルを考えて"})
        self.assertIn("DBはPostgreSQL", r["reply"])

    def test_ai_error_is_api_error(self):
        cid = self._chat(); Mock.mode = "429"
        with self.assertRaises(server.ApiError) as c:
            server.api_chat({"chatId": cid, "expertId": 1, "message": "a"})
        self.assertEqual(c.exception.code, "AI_API_ERROR"); self.assertTrue(c.exception.retryable)

    def test_artifact_roundtrip(self):
        cid = self._chat()
        a = server.handle("POST", "/api/artifacts", {}, {"chatId": cid, "type": "基本設計書", "title": "t", "body": "b"})
        got = server.handle("GET", "/api/artifacts/%d" % a["artifactId"], {}, {})
        self.assertEqual(got["chat_id"], cid)
        with self.assertRaises(server.ApiError):
            server.handle("POST", "/api/artifacts", {}, {"chatId": cid, "type": "x", "title": "", "body": "b"})


class TestNoHardcodedKey(unittest.TestCase):
    def test_no_key_in_sources(self):
        import re
        pat = re.compile(r"(sk-[A-Za-z0-9_\-]{20,}|AIza[0-9A-Za-z_\-]{30,})")
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        for dp, _, fs in os.walk(root):
            for f in fs:
                if f.endswith((".py", ".html", ".sql", ".md", ".example")):
                    with open(os.path.join(dp, f), encoding="utf-8") as fh:
                        self.assertIsNone(pat.search(fh.read()), f)


if __name__ == "__main__":
    unittest.main()
