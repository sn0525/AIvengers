-- 0007: event_logs.event_type に許可する値の制約を足す
-- 値は、フロントの src/lib/logger.ts の EVENT と同じにしている。
-- logger.ts の EVENT を変えたら、新しいマイグレーションで制約も作り直すこと。

ALTER TABLE event_logs
  ADD CONSTRAINT event_logs_event_type_check
  CHECK (event_type IN (
    'session_start',   -- 実験の開始
    'step_enter',      -- 工程に入った
    'step_exit',       -- 工程から出た
    'question',        -- 専門AIに質問した(prompt_length に文字数)
    'session_end'      -- 実験の終了
  ));
