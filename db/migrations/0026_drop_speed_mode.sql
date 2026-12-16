-- 0026: スピード開発モード削除に伴い、メッセージのフラグを削除
alter table ws_messages
  drop column if exists speed_mode;
