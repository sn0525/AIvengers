-- 0018: アプリ設定（AI API キーなど）を暗号化して保存する
create table if not exists ws_app_settings (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);
