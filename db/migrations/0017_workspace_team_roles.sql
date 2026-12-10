-- 0017: 専門 AI を PM / SE / UI-UX / DB / QA に変更する
-- 旧 5 体の会話キーは履歴参照用に許可したまま残す。
alter table ws_conversations
  drop constraint ws_conversations_expert_key_check;

alter table ws_conversations
  add constraint ws_conversations_expert_key_check
  check (
    expert_key is null
    or expert_key in (
      'team', 'pm', 'se', 'uiux', 'db', 'qa',
      'planner', 'architect', 'engineer', 'critic', 'integrator'
    )
  );
