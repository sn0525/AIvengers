-- 0003: chats(チャット=会話のまとまり)
-- 削除は論理削除(deleted_at)にする(案)。評価実験のログ(#1827)を消さないため。

CREATE TABLE chats (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title      text,                                   -- 一覧に表示する題名
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),     -- 最終更新日時。一覧の並び替えに使う
  deleted_at timestamptz                             -- NULL でなければ削除済み(論理削除)
);

-- #1795「新しい順」の一覧用。削除済みは索引に入れない。
CREATE INDEX chats_user_updated_idx
  ON chats (user_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER chats_touch_updated_at
  BEFORE UPDATE ON chats
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
