-- 0016: 専門 AI ごとに複数会話を持てるようにし、最新会話を選べるようにする
drop index if exists ws_conversations_project_expert_key;

create index ws_conversations_project_expert_recent
  on ws_conversations (project_id, expert_key, updated_at desc)
  where experiment_session_id is null and expert_key is not null;
