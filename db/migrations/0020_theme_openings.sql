-- 0020: 各AIが画面で最初に話しかける内容
alter table ws_development_themes
  add column if not exists next_action text,
  add column if not exists decision text,
  add column if not exists greeting text;
