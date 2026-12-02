-- PostgreSQL版（未検証の参考用）。SQLite版 schema.sql と同じ構造。
-- 注意: server.py はこのファイルを使わない（SQLite専用）。本番DB（PostgreSQL17+pgvector, #1774）への適用は未実施。
CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, display_name VARCHAR(50) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS projects (id SERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS experts (id SERIAL PRIMARY KEY, name VARCHAR(30) NOT NULL, role_definition TEXT NOT NULL, personality TEXT, system_prompt TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chats (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id), project_id INT NOT NULL REFERENCES projects(id), title VARCHAR(100) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS messages (id SERIAL PRIMARY KEY, chat_id INT NOT NULL REFERENCES chats(id), role VARCHAR(10) NOT NULL CHECK (role IN ('user','assistant')), expert_id INT REFERENCES experts(id), content TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, id);
CREATE TABLE IF NOT EXISTS artifacts (id SERIAL PRIMARY KEY, chat_id INT NOT NULL REFERENCES chats(id), type VARCHAR(30) NOT NULL, title VARCHAR(100) NOT NULL, body TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS shared_context (id SERIAL PRIMARY KEY, project_id INT NOT NULL REFERENCES projects(id), kind VARCHAR(20) NOT NULL CHECK (kind IN ('decision','constraint','summary')), content TEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS phase_status (id SERIAL PRIMARY KEY, project_id INT NOT NULL REFERENCES projects(id), phase VARCHAR(20) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','done')), assignee VARCHAR(50), due_date DATE, UNIQUE (project_id, phase));
CREATE TABLE IF NOT EXISTS event_logs (id SERIAL PRIMARY KEY, chat_id INT REFERENCES chats(id), user_id INT, expert_id INT REFERENCES experts(id), event_type VARCHAR(30) NOT NULL, phase VARCHAR(20), latency_ms INT, prompt_tokens INT, completion_tokens INT, occurred_at TIMESTAMP NOT NULL DEFAULT now());
