-- 0012: 新設計のワークスペース用テーブル（ws_ 接頭辞）
-- 既存テーブルとは結合しない。FK は ws_ 内で完結させる。
-- このファイルは scripts/migrate.mjs により 1 トランザクションで適用される。

create extension if not exists vector;
create extension if not exists pg_trgm;

-- ---------- プロジェクト・工程 ----------
create table ws_projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table ws_steps (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references ws_projects (id) on delete cascade,
  ordinal      int  not null,
  name         text not null,
  status       text not null default 'todo'
               check (status in ('todo', 'active', 'done')),
  started_at   timestamptz,
  completed_at timestamptz,
  unique (project_id, ordinal)
);

create unique index ws_steps_one_active
  on ws_steps (project_id) where status = 'active';

-- ---------- 資料・チャンク ----------
create table ws_documents (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references ws_projects (id) on delete cascade,
  title      text not null,
  kind       text not null default 'md'
             check (kind in ('md', 'txt', 'paste')),
  content    text not null,
  char_count int  not null default 0,
  status     text not null default 'processing'
             check (status in ('processing', 'ready', 'failed')),
  error      text,
  created_at timestamptz not null default now()
);

create table ws_chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references ws_documents (id) on delete cascade,
  ordinal     int  not null,
  heading     text not null default '',
  content     text not null,
  char_count  int  not null default 0,
  embedding   vector(384),
  created_at  timestamptz not null default now(),
  unique (document_id, ordinal)
);

create index ws_chunks_document_idx on ws_chunks (document_id);
create index ws_chunks_embedding_idx
  on ws_chunks using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);
create index ws_chunks_content_trgm_idx
  on ws_chunks using gin (content gin_trgm_ops);

-- ---------- 実験の参加者・セッション ----------
create table ws_participants (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  order_index int  not null check (order_index between 0 and 3),
  created_at  timestamptz not null default now()
);

create table ws_experiment_sessions (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references ws_participants (id) on delete cascade,
  condition      char(1) not null check (condition in ('A', 'B', 'C', 'D')),
  task_no        int  not null check (task_no between 1 and 4),
  position       int  not null check (position between 1 and 4),
  status         text not null default 'pending'
                 check (status in ('pending', 'active', 'completed', 'aborted')),
  started_at     timestamptz,
  ended_at       timestamptz,
  unique (participant_id, position),
  unique (participant_id, condition),
  unique (participant_id, task_no)
);

-- ---------- 会話・実行 ----------
-- ws_conversations は ws_experiment_sessions を参照するため、sessions の後に作る。
create table ws_conversations (
  id                    uuid primary key default gen_random_uuid(),
  project_id            uuid not null references ws_projects (id) on delete cascade,
  title                 text not null default '新しい会話',
  condition             char(1) check (condition in ('A', 'B', 'C', 'D')),
  experiment_session_id uuid references ws_experiment_sessions (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table ws_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ws_conversations (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'system')),
  expert_id       text,
  content         text not null default '',
  reasoning       text,
  tokens_in       int  not null default 0,
  tokens_out      int  not null default 0,
  latency_ms      int,
  created_at      timestamptz not null default now()
);

create index ws_messages_conversation_idx
  on ws_messages (conversation_id, created_at);

create table ws_runs (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ws_conversations (id) on delete cascade,
  message_id      uuid references ws_messages (id) on delete set null,
  mode            text not null check (mode in ('single', 'expert', 'rag', 'multi')),
  condition       char(1) check (condition in ('A', 'B', 'C', 'D')),
  model           text not null,
  status          text not null default 'running'
                  check (status in ('running', 'done', 'aborted', 'error')),
  agent_count     int  not null default 1,
  tokens_in       int,
  tokens_out      int,
  cost_usd        numeric(10, 6),
  latency_ms      int,
  error           text,
  created_at      timestamptz not null default now(),
  completed_at    timestamptz
);

create table ws_run_steps (
  id         uuid primary key default gen_random_uuid(),
  run_id     uuid not null references ws_runs (id) on delete cascade,
  expert_id  text not null,
  ordinal    int  not null,
  status     text not null default 'pending'
             check (status in ('pending', 'running', 'done', 'failed', 'skipped')),
  content    text not null default '',
  tokens_in  int,
  tokens_out int,
  latency_ms int,
  error      text,
  unique (run_id, ordinal)
);

create table ws_citations (
  id         uuid primary key default gen_random_uuid(),
  message_id uuid not null references ws_messages (id) on delete cascade,
  chunk_id   uuid references ws_chunks (id) on delete set null,
  marker     int  not null,
  rank       int  not null default 0,
  score      real not null default 0,
  quote      text not null default '',
  unique (message_id, marker)
);

-- ---------- 資産 ----------
create table ws_artifacts (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references ws_projects (id) on delete cascade,
  title             text not null,
  kind              text not null default 'note'
                    check (kind in ('requirements', 'design', 'minutes', 'note')),
  content           text not null,
  source_message_id uuid references ws_messages (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table ws_decisions (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references ws_projects (id) on delete cascade,
  code              text not null,
  body              text not null,
  rationale         text not null default '',
  status            text not null default 'proposed'
                    check (status in ('proposed', 'agreed', 'rejected')),
  source_message_id uuid references ws_messages (id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (project_id, code)
);

-- ---------- 実験ログ ----------
create table ws_experiment_events (
  id          bigserial primary key,
  event_uid   uuid not null unique,
  session_id  uuid not null references ws_experiment_sessions (id) on delete cascade,
  type        text not null,
  step        text not null default '',
  payload     jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null,
  client_ts   timestamptz,
  received_at timestamptz not null default now()
);

create index ws_experiment_events_session_idx
  on ws_experiment_events (session_id, occurred_at);
create index ws_experiment_events_type_idx
  on ws_experiment_events (type);

create table ws_sus_responses (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null unique references ws_participants (id) on delete cascade,
  answers        jsonb not null,
  score          numeric(5, 2) not null,
  created_at     timestamptz not null default now()
);

create table ws_evaluations (
  id                uuid primary key default gen_random_uuid(),
  participant_id    uuid not null references ws_participants (id) on delete cascade,
  condition         char(1) not null check (condition in ('A', 'B', 'C', 'D')),
  rater             text not null,
  accuracy          int not null check (accuracy between 0 and 4),
  evidence          int not null check (evidence between 0 and 4),
  comprehensiveness int not null check (comprehensiveness between 0 and 4),
  consistency       int not null check (consistency between 0 and 4),
  note              text not null default '',
  created_at        timestamptz not null default now(),
  unique (participant_id, condition, rater)
);

-- ---------- updated_at トリガ ----------
-- 既存の set_updated_at() とは別に、ws_ 用の関数を新設する。
create or replace function ws_touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger ws_projects_updated
  before update on ws_projects for each row execute function ws_touch_updated_at();
create trigger ws_conversations_updated
  before update on ws_conversations for each row execute function ws_touch_updated_at();
create trigger ws_artifacts_updated
  before update on ws_artifacts for each row execute function ws_touch_updated_at();
