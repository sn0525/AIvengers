-- 0027: 5人の提案をまとめて確定するための選択回答とおすすめ案
alter table ws_development_themes
  add column if not exists decision_answer text;
alter table ws_development_themes
  add column if not exists recommended_option text;
