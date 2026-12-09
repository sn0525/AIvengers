-- 0014: 予備データ（P01 など）を正式分析から除外するためのフラグ
alter table ws_participants
  add column is_pilot boolean not null default false;

create index ws_participants_pilot_idx on ws_participants (is_pilot);
