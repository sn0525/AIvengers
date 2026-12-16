-- 0024: そのAIでの決定がまとまり、次のAIへ進めるか
alter table ws_development_themes
  add column if not exists ready_for_next boolean not null default false;
