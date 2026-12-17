-- 0028: AIが操作するプロジェクト内ファイルと、ファイル操作の常時許可設定
create table if not exists ws_project_files (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references ws_projects (id) on delete cascade,
  path        text not null,
  content     text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, path)
);

create table if not exists ws_project_ai_permissions (
  project_id  uuid not null references ws_projects (id) on delete cascade,
  tool        text not null,
  allowed     boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (project_id, tool)
);
