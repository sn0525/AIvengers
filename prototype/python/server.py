# -*- coding: utf-8 -*-
"""Aivengers 試作サーバ（prototype/python）。Next.js本体とは別の、ローカル検証用の実装。
標準ライブラリのみ・DBはSQLite専用（本番DBのPostgreSQL＋pgvector（#1774）には未対応）。
起動: python server.py  →  http://127.0.0.1:8000"""
import csv, io, json, os, re, sqlite3
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import config, ai_client

PHASES = [("planning", "企画"), ("requirements", "要件定義"), ("design", "設計"),
          ("uiux_db", "UI/UX・DB"), ("implementation", "実装"), ("test", "テスト")]
PHASE_NAME = dict(PHASES)
NEXT_TASK = {
    "planning": "目的・対象利用者・作りたいものを1〜2文で整理する",
    "requirements": "機能一覧と優先順位を決める",
    "design": "画面一覧・テーブル設計・API仕様を作る",
    "uiux_db": "画面遷移図とER図を作る",
    "implementation": "決めた設計に沿って機能を実装する",
    "test": "テスト項目表に沿って確認する",
}
DESIGN_MISSING = ["画面一覧", "テーブル設計", "API仕様"]
IMPL_WORDS = re.compile(r"(コード(を|も)?(書|作|生成)|実装して|実装を|実装したい|プログラム(を)?(書|作)|ソースコード|implement|write (the )?code)", re.I)
UID, PID = 1, 1   # 認証方式が未確定（#1813）のため、利用者・プロジェクトは固定。外部公開しないこと

EXPERTS = [
    ("PM AI", "プロジェクト全体の進行・タスク管理", "落ち着いて段取りを示す口調",
     "あなたはPM（プロジェクトマネージャ）の専門AIです。開発経験の浅い学習者に、進め方・タスクの分け方・優先順位・進捗の確認方法を、やさしく具体的に教えてください。"),
    ("SE AI", "要件整理・システム設計", "論理的で丁寧な口調",
     "あなたはSE（システムエンジニア）の専門AIです。要件の整理、機能の洗い出し、システム構成や設計を、学習者が理解できるように順序立てて説明してください。"),
    ("UI/UX AI", "画面・操作方法・ユーザー体験の設計", "親しみやすい口調",
     "あなたはUI/UXの専門AIです。画面構成・操作の流れ・分かりやすさを、利用者目線で具体的に提案してください。"),
    ("DB AI", "データベース設計・データ構造の検討", "正確さを重んじる口調",
     "あなたはデータベースの専門AIです。テーブル・列・リレーションの設計を、理由とともに分かりやすく説明してください。"),
    ("QA AI", "テスト・問題点・品質の確認", "慎重で観点が細かい口調",
     "あなたはQA（品質保証）の専門AIです。テスト観点・テスト項目・起こりうる問題点を漏れなく挙げ、確認方法を説明してください。"),
]


class ApiError(Exception):
    def __init__(self, code, message, status=400, retryable=False):
        self.code, self.message, self.status, self.retryable = code, message, status, retryable


def db():
    c = sqlite3.connect(config.DB_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c


def init_db():
    c = db()
    with open(os.path.join(config.BASE_DIR, "schema.sql"), encoding="utf-8") as f:
        c.executescript(f.read())
    if not c.execute("SELECT 1 FROM users").fetchone():
        c.execute("INSERT INTO users(id,display_name) VALUES(?,?)", (UID, "学習者"))
        c.execute("INSERT INTO projects(id,name) VALUES(?,?)", (PID, "Aivengers"))
    if not c.execute("SELECT 1 FROM experts").fetchone():
        for n, r, p, s in EXPERTS:
            c.execute("INSERT INTO experts(name,role_definition,personality,system_prompt) VALUES(?,?,?,?)", (n, r, p, s))
    for ph, _ in PHASES:
        c.execute("INSERT OR IGNORE INTO phase_status(project_id,phase) VALUES(?,?)", (PID, ph))
    c.commit(); c.close()


def rows(c, sql, args=()):
    return [dict(r) for r in c.execute(sql, args).fetchall()]


def current_phase(c):
    for r in c.execute("SELECT phase,status FROM phase_status WHERE project_id=? ORDER BY id", (PID,)):
        if r["status"] != "done":
            return r["phase"]
    return PHASES[-1][0]


def log(c, chat_id, expert_id, event, phase=None, latency=None, pt=None, ct=None):
    c.execute("INSERT INTO event_logs(chat_id,user_id,expert_id,event_type,phase,latency_ms,prompt_tokens,completion_tokens) VALUES(?,?,?,?,?,?,?,?)",
              (chat_id, UID, expert_id, event, phase, latency, pt, ct))


def build_system(c, expert):
    ph = current_phase(c)
    parts = [expert["system_prompt"]]
    if expert["personality"]:
        parts.append("【話し方・性格】" + expert["personality"])
    parts.append("【現在の工程】%s／次の作業：%s" % (PHASE_NAME[ph], NEXT_TASK[ph]))
    ctx = rows(c, "SELECT kind,content FROM shared_context WHERE project_id=? ORDER BY id", (PID,))
    label = {"decision": "決定事項", "constraint": "制約", "summary": "これまでの会話の要約"}
    if ctx:
        parts.append("【共有情報（他の専門AIとの共有）】\n" + "\n".join("- %s：%s" % (label[x["kind"]], x["content"]) for x in ctx))
    arts = rows(c, "SELECT a.type,a.title FROM artifacts a JOIN chats ch ON ch.id=a.chat_id WHERE ch.project_id=? ORDER BY a.id DESC LIMIT 10", (PID,))
    if arts:
        parts.append("【保存済みの成果物】" + "、".join("%s（%s）" % (a["title"], a["type"]) for a in arts))
    if config.WHY_HINT:
        parts.append("回答の最後に、その作業がなぜ必要か（省略した場合のリスク）を1〜2文で添えてください。")
    parts.append("学習者向けに、専門用語は短く補足しながら日本語で答えてください。")
    return "\n\n".join(parts)


def update_summary(c, chat_id):
    msgs = rows(c, "SELECT role,content FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT 6", (chat_id,))[::-1]
    text = " / ".join(("Q:" if m["role"] == "user" else "A:") + m["content"].replace("\n", " ")[:80] for m in msgs)
    row = c.execute("SELECT id FROM shared_context WHERE project_id=? AND kind='summary'", (PID,)).fetchone()
    if row:
        c.execute("UPDATE shared_context SET content=?, updated_at=datetime('now','localtime') WHERE id=?", (text, row["id"]))
    else:
        c.execute("INSERT INTO shared_context(project_id,kind,content) VALUES(?,?,?)", (PID, "summary", text))


# ---------------- API処理 ----------------
def api_chat(b):
    msg = (b.get("message") or "").strip()
    if not msg:
        raise ApiError("INVALID_INPUT", "質問を入力してください")
    if len(msg) > config.MAX_MESSAGE_CHARS:
        raise ApiError("INVALID_INPUT", "質問は%d文字以内にしてください" % config.MAX_MESSAGE_CHARS)
    c = db()
    try:
        chat = c.execute("SELECT * FROM chats WHERE id=?", (b.get("chatId"),)).fetchone()
        expert = c.execute("SELECT * FROM experts WHERE id=?", (b.get("expertId"),)).fetchone()
        if not chat or not expert:
            raise ApiError("NOT_FOUND", "チャットまたは専門AIが見つかりません", 404)
        phase = current_phase(c)
        design_done = c.execute("SELECT status FROM phase_status WHERE project_id=? AND phase='design'", (PID,)).fetchone()["status"] == "done"
        if IMPL_WORDS.search(msg) and not design_done:
            if not b.get("ignoreWarning"):
                log(c, chat["id"], expert["id"], "warning_shown", phase); c.commit()
                return {"messageId": None, "expertId": expert["id"], "reply": None, "phase": phase,
                        "warning": {"type": "PHASE_SKIP", "message": "実装の前に設計が必要です。先に次の作業を進めると、あとで手戻りが起きやすくなります。",
                                    "missing": DESIGN_MISSING}}
            log(c, chat["id"], expert["id"], "warning_ignored", phase)
        last = c.execute("SELECT expert_id FROM messages WHERE chat_id=? AND role='assistant' ORDER BY id DESC LIMIT 1", (chat["id"],)).fetchone()
        if last and last["expert_id"] != expert["id"]:
            log(c, chat["id"], expert["id"], "switch_expert", phase)
        c.execute("INSERT INTO messages(chat_id,role,content) VALUES(?,?,?)", (chat["id"], "user", msg))
        if chat["title"] == "新しいチャット":
            c.execute("UPDATE chats SET title=? WHERE id=?", (msg[:20], chat["id"]))
        log(c, chat["id"], expert["id"], "ask", phase); c.commit()
        hist = rows(c, "SELECT m.role,m.content,e.name AS en FROM messages m LEFT JOIN experts e ON e.id=m.expert_id WHERE m.chat_id=? ORDER BY m.id DESC LIMIT ?",
                    (chat["id"], config.HISTORY_LIMIT))[::-1]
        history = [{"role": h["role"], "content": ("【%s】" % h["en"] + h["content"]) if (h["role"] == "assistant" and h["en"]) else h["content"]} for h in hist]
        try:
            r = ai_client.chat(build_system(c, expert), history)
        except ai_client.AiError as e:
            raise ApiError(e.code, e.message, e.status, e.retryable)
        cur = c.execute("INSERT INTO messages(chat_id,role,expert_id,content) VALUES(?,?,?,?)", (chat["id"], "assistant", expert["id"], r["text"]))
        update_summary(c, chat["id"])
        log(c, chat["id"], expert["id"], "answer", phase, r["latency_ms"], r["prompt_tokens"], r["completion_tokens"]); c.commit()
        return {"messageId": cur.lastrowid, "expertId": expert["id"], "reply": r["text"], "phase": phase, "warning": None,
                "usage": {"latencyMs": r["latency_ms"], "promptTokens": r["prompt_tokens"], "completionTokens": r["completion_tokens"]}}
    finally:
        c.close()


def handle(method, path, q, body):
    c = db()
    try:
        m = re.fullmatch(r"/api/(.+)", path)
        if not m:
            raise ApiError("NOT_FOUND", "not found", 404)
        route = m.group(1)
        if method == "POST" and route == "chat":
            c.close(); return api_chat(body)
        if route == "experts" and method == "GET":
            return rows(c, "SELECT * FROM experts ORDER BY id")
        mm = re.fullmatch(r"experts/(\d+)", route)
        if mm and method == "PUT":
            for k in ("name", "role_definition", "system_prompt"):
                if not (body.get(k) or "").strip():
                    raise ApiError("INVALID_INPUT", "%s は必須です" % k)
            c.execute("UPDATE experts SET name=?,role_definition=?,personality=?,system_prompt=? WHERE id=?",
                      (body["name"], body["role_definition"], body.get("personality") or "", body["system_prompt"], mm.group(1)))
            c.commit(); return {"ok": True}
        if route == "chats" and method == "GET":
            return rows(c, "SELECT id,title,created_at FROM chats WHERE project_id=? ORDER BY id DESC LIMIT 100", (PID,))
        if route == "chats" and method == "POST":
            cur = c.execute("INSERT INTO chats(user_id,project_id,title) VALUES(?,?,?)", (UID, PID, (body.get("title") or "新しいチャット")[:100]))
            c.commit(); return {"chatId": cur.lastrowid}
        mm = re.fullmatch(r"chats/(\d+)", route)
        if mm and method == "GET":
            ch = c.execute("SELECT id,title,created_at FROM chats WHERE id=?", (mm.group(1),)).fetchone()
            if not ch:
                raise ApiError("NOT_FOUND", "チャットが見つかりません", 404)
            return {"chat": dict(ch),
                    "messages": rows(c, "SELECT m.id,m.role,m.content,m.expert_id,e.name AS expert_name,m.created_at FROM messages m LEFT JOIN experts e ON e.id=m.expert_id WHERE m.chat_id=? ORDER BY m.id", (ch["id"],)),
                    "artifacts": rows(c, "SELECT id,type,title,created_at FROM artifacts WHERE chat_id=? ORDER BY id", (ch["id"],))}
        if route == "artifacts" and method == "POST":
            for k in ("type", "title", "body"):
                if not (body.get(k) or "").strip():
                    raise ApiError("INVALID_INPUT", "%s は必須です" % k)
            if not c.execute("SELECT 1 FROM chats WHERE id=?", (body.get("chatId"),)).fetchone():
                raise ApiError("NOT_FOUND", "チャットが見つかりません", 404)
            cur = c.execute("INSERT INTO artifacts(chat_id,type,title,body) VALUES(?,?,?,?)", (body["chatId"], body["type"][:30], body["title"][:100], body["body"]))
            c.commit(); return {"artifactId": cur.lastrowid}
        if route == "artifacts" and method == "GET":
            return rows(c, "SELECT a.id,a.chat_id,a.type,a.title,a.created_at FROM artifacts a ORDER BY a.id DESC")
        mm = re.fullmatch(r"artifacts/(\d+)", route)
        if mm and method == "GET":
            r = c.execute("SELECT * FROM artifacts WHERE id=?", (mm.group(1),)).fetchone()
            if not r:
                raise ApiError("NOT_FOUND", "成果物が見つかりません", 404)
            return dict(r)
        if route == "phases" and method == "GET":
            cp = current_phase(c)
            return {"current": cp, "next": NEXT_TASK[cp],
                    "phases": [dict(r, label=PHASE_NAME[r["phase"]]) for r in c.execute("SELECT phase,status,assignee,due_date FROM phase_status WHERE project_id=? ORDER BY id", (PID,))]}
        mm = re.fullmatch(r"phases/(\w+)", route)
        if mm and method == "PUT":
            if mm.group(1) not in PHASE_NAME or body.get("status") not in ("not_started", "in_progress", "done"):
                raise ApiError("INVALID_INPUT", "工程または状態が正しくありません")
            c.execute("UPDATE phase_status SET status=?,assignee=?,due_date=? WHERE project_id=? AND phase=?",
                      (body["status"], body.get("assignee"), body.get("due_date"), PID, mm.group(1)))
            log(c, None, None, "phase_change", mm.group(1)); c.commit(); return {"ok": True}
        if route == "context" and method == "GET":
            return rows(c, "SELECT id,kind,content,updated_at FROM shared_context WHERE project_id=? ORDER BY id", (PID,))
        if route == "context" and method == "POST":
            if body.get("kind") not in ("decision", "constraint") or not (body.get("content") or "").strip():
                raise ApiError("INVALID_INPUT", "kind（decision/constraint）とcontentが必要です")
            c.execute("INSERT INTO shared_context(project_id,kind,content) VALUES(?,?,?)", (PID, body["kind"], body["content"].strip()[:500]))
            c.commit(); return {"ok": True}
        if route == "logs.csv" and method == "GET":
            out = io.StringIO(); w = csv.writer(out)
            w.writerow(["occurred_at", "anonymous_user", "chat_id", "expert", "event_type", "phase", "latency_ms", "prompt_tokens", "completion_tokens"])
            for r in c.execute("SELECT l.*,e.name AS en FROM event_logs l LEFT JOIN experts e ON e.id=l.expert_id ORDER BY l.id"):
                w.writerow([r["occurred_at"], "U%s" % r["user_id"], r["chat_id"], r["en"], r["event_type"], r["phase"], r["latency_ms"], r["prompt_tokens"], r["completion_tokens"]])
            return ("csv", "\ufeff" + out.getvalue())
        if route == "status" and method == "GET":
            return {"apiKeySet": not config.api_key_missing(), "provider": config.PROVIDER, "model": config.MODEL}
        raise ApiError("NOT_FOUND", "not found", 404)
    finally:
        try: c.close()
        except Exception: pass


class H(BaseHTTPRequestHandler):
    def _send(self, status, data, ctype="application/json; charset=utf-8", extra=None):
        b = data if isinstance(data, bytes) else data.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b)))
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)

    def _do(self, method):
        u = urlparse(self.path)
        if method == "GET" and not u.path.startswith("/api/"):
            f = os.path.join(config.BASE_DIR, "static", "index.html")
            return self._send(200, open(f, "rb").read(), "text/html; charset=utf-8")
        body = {}
        if method in ("POST", "PUT"):
            n = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
            except ValueError:
                return self._send(400, json.dumps({"error": {"code": "INVALID_INPUT", "message": "JSONの形式が正しくありません", "retryable": False}}, ensure_ascii=False))
        try:
            res = handle(method, u.path, parse_qs(u.query), body)
            if isinstance(res, tuple):
                return self._send(200, res[1], "text/csv; charset=utf-8", {"Content-Disposition": "attachment; filename=aivengers_logs.csv"})
            self._send(200, json.dumps(res, ensure_ascii=False))
        except ApiError as e:
            self._send(e.status, json.dumps({"error": {"code": e.code, "message": e.message, "retryable": e.retryable}}, ensure_ascii=False))
        except Exception as e:  # サーバは止めない
            print("ERROR", repr(e))
            self._send(500, json.dumps({"error": {"code": "DB_ERROR", "message": "サーバ内でエラーが発生しました", "retryable": True}}, ensure_ascii=False))

    def do_GET(self): self._do("GET")
    def do_POST(self): self._do("POST")
    def do_PUT(self): self._do("PUT")
    def log_message(self, *a): pass


if __name__ == "__main__":
    init_db()
    if config.api_key_missing():
        print("【注意】APIキー未設定です。.env.example を .env にコピーし、AIVENGERS_API_KEY（「APIキー入力」の場所）にAPIキーを入れて再起動してください。")
    print("起動: http://%s:%d  （終了は Ctrl+C）" % (config.HOST, config.PORT))
    ThreadingHTTPServer((config.HOST, config.PORT), H).serve_forever()
