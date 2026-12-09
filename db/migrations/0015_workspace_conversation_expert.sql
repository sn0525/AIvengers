-- 0015: 通常会話を専門 AI / チームごとに分離する
-- 実験会話（experiment_session_id が非 NULL）は expert_key を使わない。
alter table ws_conversations
  add column expert_key text
  check (
    expert_key is null
    or expert_key in ('team', 'planner', 'architect', 'engineer', 'critic', 'integrator')
  );

create unique index ws_conversations_project_expert_key
  on ws_conversations (project_id, expert_key)
  where experiment_session_id is null and expert_key is not null;
