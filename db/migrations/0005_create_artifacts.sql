-- 0005: artifacts(成果物)

CREATE TABLE artifacts (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id    uuid        NOT NULL REFERENCES chats (id) ON DELETE CASCADE,       -- どの会話から生まれたか
  message_id uuid        REFERENCES messages (id) ON DELETE SET NULL,            -- もとになった発言
  title      text        NOT NULL,
  kind       text        NOT NULL,                  -- 成果物の種類(例: 要件定義書、基本設計書)
  content    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- #1796「一覧・詳細の取得」用。
CREATE INDEX artifacts_chat_created_idx ON artifacts (chat_id, created_at DESC);
CREATE INDEX artifacts_message_idx      ON artifacts (message_id);
