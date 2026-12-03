-- 0008: projects(プロジェクト)
-- 画面S3/S4のプロジェクト。チャットはプロジェクトに所属する。

CREATE TABLE projects (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name        text        NOT NULL,
  description text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

-- 一覧はユーザーごとに新しい順。削除済みは索引に入れない。
CREATE INDEX projects_user_updated_idx
  ON projects (user_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER projects_touch_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
