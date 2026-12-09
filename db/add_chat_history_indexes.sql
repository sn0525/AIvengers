-- 会話一覧（project_id で絞り込み、created_at の降順）を速くする
CREATE INDEX IF NOT EXISTS idx_chats_project_created
  ON chats (project_id, created_at DESC);

-- 会話の読み込み（chat_id で絞り込み、created_at の昇順）を速くする
CREATE INDEX IF NOT EXISTS idx_messages_chat_created
  ON messages (chat_id, created_at);