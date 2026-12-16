-- 0019: 5体チームの会話から決まった、各専門AIの開発テーマ
create table if not exists ws_development_themes (
  project_id             uuid not null references ws_projects (id) on delete cascade,
  expert_key             text not null check (expert_key in ('pm', 'se', 'uiux', 'db', 'qa')),
  theme                  text not null,
  source_conversation_id uuid references ws_conversations (id) on delete set null,
  updated_at             timestamptz not null default now(),
  primary key (project_id, expert_key)
);
