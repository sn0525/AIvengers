-- 0025: スピード開発で送ったユーザーメッセージを記録する
alter table ws_messages
  add column if not exists speed_mode boolean not null default false;
