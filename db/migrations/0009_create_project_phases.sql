-- 0009: project_phases(プロジェクトごとの工程)
-- S4の工程表示・進捗管理用。工程の状態はプロジェクトごとに持つ。

CREATE TABLE project_phases (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   uuid        NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  code         text        NOT NULL,                 -- requirements / design / implementation / test / release
  name         text        NOT NULL,
  sort_order   integer     NOT NULL DEFAULT 0,
  status       text        NOT NULL DEFAULT 'not_started'
                           CHECK (status IN ('not_started', 'in_progress', 'done', 'skipped')),
  assignee     text,
  due_date     date,
  started_at   timestamptz,
  completed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);

CREATE INDEX project_phases_project_sort_idx
  ON project_phases (project_id, sort_order);

-- 同時に in_progress にできる工程は1つだけ。
CREATE UNIQUE INDEX project_phases_one_in_progress_idx
  ON project_phases (project_id)
  WHERE status = 'in_progress';

CREATE TRIGGER project_phases_touch_updated_at
  BEFORE UPDATE ON project_phases
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
