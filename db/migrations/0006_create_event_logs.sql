-- 0006: event_logs(操作ログ・対話ログ)#1827
-- フロント側の logger.ts(localStorage 版)の項目に合わせている。
-- CSVの列: log_id, session_id, occurred_at, event_type, step, specialist, prompt_length
--
-- 個人情報を含まない方針のため、次の2点を守る。
--   ・質問の本文は持たず、文字数(prompt_length)だけを記録する
--   ・users / chats への外部キーは持たない(匿名のセッションIDだけで集計する)
--
-- log_id だけ、他のテーブルと違って連番(UUIDではない)。
-- ログは件数が多く、URLにも出ず、CSVで時系列に並べやすいため。

CREATE TABLE event_logs (
  log_id        bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id    text        NOT NULL,        -- 匿名のセッションID(例: s_0a1b2c3d)
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  event_type    text        NOT NULL,        -- session_start / session_end / step_enter / step_exit / question
  step          text,                        -- 工程名(step_enter / step_exit / question で使う)
  specialist    text,                        -- 質問先の専門AI(logger.ts の値のまま。例: engineer)
  prompt_length integer     CHECK (prompt_length >= 0)  -- 質問の文字数(question のときだけ)
);

-- event_type の値は CHECK 制約にしていない。logger.ts の EVENT の値を確認してから、
-- 別のマイグレーションで制約を足す。

-- セッションごとに時系列で取り出す(工程の滞在時間の集計、CSV出力)。
CREATE INDEX event_logs_session_idx ON event_logs (session_id, occurred_at);
CREATE INDEX event_logs_type_idx    ON event_logs (event_type);
