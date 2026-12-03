-- 0011: chats.project_id(チャットが所属するプロジェクト)
-- 既存データの移行のためNULL許容。新規作成時はAPI側で必須にする。

ALTER TABLE chats
  ADD COLUMN project_id uuid REFERENCES projects (id) ON DELETE CASCADE;

CREATE INDEX chats_project_updated_idx
  ON chats (project_id, updated_at DESC)
  WHERE deleted_at IS NULL;
