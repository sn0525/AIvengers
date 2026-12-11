-- 0001: users(ユーザ)と、更新日時を自動で更新する共通関数
-- 主キーは UUID(#1778 の判断ポイントの案)。PostgreSQL 13 以降は gen_random_uuid() が標準で使える。

CREATE TABLE users (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text        NOT NULL,                 -- 表示名。個人情報は最小限にする
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- updated_at を持つテーブルで共通に使う。UPDATE のたびに更新日時を now() にする。
CREATE FUNCTION touch_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
