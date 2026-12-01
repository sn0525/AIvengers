-- Aivengers テーブル定義（チケット#1778 / 詳細設計書7章）
-- SQLite用（試作サーバ server.py が使用）。PostgreSQL版 schema_postgres.sql は参考用で未検証・未適用。
CREATE TABLE IF NOT EXISTS users (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS projects (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS experts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  role_definition TEXT NOT NULL,
  personality     TEXT,
  system_prompt   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chats (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  project_id INTEGER NOT NULL REFERENCES projects(id),
  title      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id    INTEGER NOT NULL REFERENCES chats(id),
  role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
  expert_id  INTEGER REFERENCES experts(id),
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, id);
CREATE TABLE IF NOT EXISTS artifacts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id    INTEGER NOT NULL REFERENCES chats(id),
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS shared_context (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  kind       TEXT NOT NULL CHECK (kind IN ('decision','constraint','summary')),
  content    TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS phase_status (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  phase      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','done')),
  assignee   TEXT,
  due_date   TEXT,
  UNIQUE (project_id, phase)
);
CREATE TABLE IF NOT EXISTS event_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id     INTEGER REFERENCES chats(id),
  user_id     INTEGER,
  expert_id   INTEGER REFERENCES experts(id),
  event_type  TEXT NOT NULL,
  phase       TEXT,
  latency_ms  INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  occurred_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
