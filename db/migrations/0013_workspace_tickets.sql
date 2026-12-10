-- 0013: タスク分解チケットの永続化（P9）
-- 既存の 0001〜0012 は変更しない。ws_ 接頭辞で完結させる。

create table ws_tickets (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references ws_projects (id) on delete cascade,
  source_message_id uuid references ws_messages (id) on delete set null,
  ordinal           int  not null,
  title             text not null,
  purpose           text not null default '',
  tasks             jsonb not null default '[]'::jsonb,
  done_when         jsonb not null default '[]'::jsonb,
  priority          text not null check (priority in ('high', 'medium', 'low')),
  estimate_hours    numeric(4, 1) not null check (estimate_hours between 2 and 8),
  created_at        timestamptz not null default now()
);

create index ws_tickets_project_idx on ws_tickets (project_id, ordinal);
create index ws_tickets_source_idx on ws_tickets (source_message_id);
