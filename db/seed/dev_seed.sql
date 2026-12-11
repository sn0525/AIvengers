-- 開発用の初期データ。動作確認用で、本番には入れない。
-- 固定のUUIDを使っているので、何度流しても同じ状態になる(ON CONFLICT DO NOTHING)。
-- 専門AIの名前・説明は仮のもの。#1777 / #1797 の内容が決まったら差し替える。

INSERT INTO specialists (id, code, name, role_description, sort_order) VALUES
  ('00000000-0000-4000-8000-000000000101', 'pm',   'PM AI',    'プロジェクト全体の進行・タスク管理',     1),
  ('00000000-0000-4000-8000-000000000102', 'se',   'SE AI',    '要件の整理・システム設計',               2),
  ('00000000-0000-4000-8000-000000000103', 'uiux', 'UI/UX AI', '画面・操作方法・ユーザー体験の設計',     3),
  ('00000000-0000-4000-8000-000000000104', 'db',   'DB AI',    'データベース設計・データ構造の検討',     4),
  ('00000000-0000-4000-8000-000000000105', 'qa',   'QA AI',    'テスト・問題点・品質の確認',             5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, display_name) VALUES
  ('00000000-0000-4000-8000-000000000001', 'テストユーザ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO projects (id, user_id, name, description) VALUES
  ('00000000-0000-4000-8000-000000000501',
   '00000000-0000-4000-8000-000000000001',
   '動作確認用プロジェクト',
   'API・画面の動作確認用')
ON CONFLICT (id) DO NOTHING;

INSERT INTO project_phases
  (id, project_id, code, name, sort_order, status, assignee, started_at, completed_at) VALUES
  ('00000000-0000-4000-8000-000000000601',
   '00000000-0000-4000-8000-000000000501',
   'requirements', '要件定義', 1, 'done', '永田',
   '2026-12-01T09:00:00+09:00', '2026-12-02T18:00:00+09:00'),
  ('00000000-0000-4000-8000-000000000602',
   '00000000-0000-4000-8000-000000000501',
   'design', '設計', 2, 'in_progress', '河野',
   '2026-12-02T09:00:00+09:00', NULL),
  ('00000000-0000-4000-8000-000000000603',
   '00000000-0000-4000-8000-000000000501',
   'implementation', '実装', 3, 'not_started', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000604',
   '00000000-0000-4000-8000-000000000501',
   'test', 'テスト', 4, 'not_started', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000605',
   '00000000-0000-4000-8000-000000000501',
   'release', 'リリース', 5, 'not_started', NULL, NULL, NULL)
ON CONFLICT (project_id, code) DO NOTHING;

INSERT INTO shared_context (id, project_id, kind, content) VALUES
  ('00000000-0000-4000-8000-000000000701',
   '00000000-0000-4000-8000-000000000501',
   'decision',
   'DBはPostgreSQL 17 + pgvectorを使う'),
  ('00000000-0000-4000-8000-000000000702',
   '00000000-0000-4000-8000-000000000501',
   'constraint',
   'ローカル実験用で、外部公開しない')
ON CONFLICT (id) DO NOTHING;

INSERT INTO chats (id, user_id, project_id, title) VALUES
  ('00000000-0000-4000-8000-000000000201',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000501',
   '動作確認用のチャット')
ON CONFLICT (id) DO UPDATE SET project_id = EXCLUDED.project_id;

INSERT INTO messages (id, chat_id, role, specialist_id, content) VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'user',      NULL,                                   'タスク管理アプリを作りたいです。'),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 'assistant', '00000000-0000-4000-8000-000000000101', 'まず、誰が何のために使うのかを整理しましょう。')
ON CONFLICT (id) DO NOTHING;

INSERT INTO artifacts (id, chat_id, message_id, title, kind, content) VALUES
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000302', '要件定義書(サンプル)', '要件定義書', '# 要件定義書(サンプル)')
ON CONFLICT (id) DO NOTHING;
