-- 0021: 数字で決める判断を選択肢として提示する
alter table ws_development_themes
  add column if not exists decision_options jsonb not null default '[]'::jsonb;
