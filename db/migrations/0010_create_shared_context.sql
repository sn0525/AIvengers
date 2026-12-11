-- 0010: shared_context(専門AI間で共有する決定事項・制約・要約)
-- AIの引継ぎ(#1804)でプロンプトに渡す。summary はサーバー内部用。

CREATE TABLE shared_context (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid        NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind       text        NOT NULL CHECK (kind IN ('decision', 'constraint', 'summary')),
  content    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX shared_context_project_kind_idx
  ON shared_context (project_id, kind);

CREATE TRIGGER shared_context_touch_updated_at
  BEFORE UPDATE ON shared_context
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
