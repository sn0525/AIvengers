-- 0023: 「まずは」の後に「次は」決めることを持つ
alter table ws_development_themes
  add column if not exists next_decision text;
