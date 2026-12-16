-- 0022: どの開発工程で作った提案かを記録する
alter table ws_development_themes
  add column if not exists step_name text;
