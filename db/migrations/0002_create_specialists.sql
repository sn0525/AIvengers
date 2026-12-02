-- 0002: specialists(専門AI)
-- #1797「役割の追加・編集」「追加した専門AIを選択できる」に対応するため、固定の文字列ではなくテーブルで持つ(案)。

CREATE TABLE specialists (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text        NOT NULL UNIQUE,      -- 内部用の識別子(例: pm, se)
  name             text        NOT NULL,             -- 画面に出す名前(例: PM AI)
  role_description text,                             -- 担当範囲の説明
  personality      text,                             -- 話し方・性格(#1797)
  system_prompt    text,                             -- システムプロンプト(#1777)
  is_active        boolean     NOT NULL DEFAULT true,-- 選択肢に出すか
  sort_order       integer     NOT NULL DEFAULT 0,   -- 選択肢の並び順
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER specialists_touch_updated_at
  BEFORE UPDATE ON specialists
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
