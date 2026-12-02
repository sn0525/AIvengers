-- 0004: messages(メッセージ=会話の1発言)

CREATE TABLE messages (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id       uuid        NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
  role          text        NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  specialist_id uuid        REFERENCES specialists (id) ON DELETE SET NULL,  -- どの専門AIの発言か
  content       text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- 会話を読み込むとき、チャット内の発言を時間順に取り出す。
CREATE INDEX messages_chat_created_idx ON messages (chat_id, created_at);

-- メッセージが増えたら、チャットの最終更新日時を更新する(一覧の並び順のため)。
CREATE FUNCTION touch_chat_on_message() RETURNS trigger AS $$
BEGIN
  UPDATE chats SET updated_at = now() WHERE id = NEW.chat_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER messages_touch_chat
  AFTER INSERT ON messages
  FOR EACH ROW EXECUTE FUNCTION touch_chat_on_message();
