// DB基盤の確認スクリプト。migrate.mjs --seed の後に実行する。
// 使い方: DATABASE_URL=... node scripts/check-db.mjs
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL が設定されていません。");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
let failed = false;

async function one(sql, params = []) {
  const result = await client.query(sql, params);
  return result.rows[0];
}

function expect(name, actual, expected) {
  if (String(actual) !== String(expected)) {
    throw new Error(`${name}: expected ${expected}, got ${actual}`);
  }
  console.log(`OK ${name}: ${actual}`);
}

try {
  await client.connect();

  // テーブルの存在
  for (const table of [
    "users",
    "specialists",
    "projects",
    "project_phases",
    "chats",
    "messages",
    "artifacts",
    "shared_context",
    "event_logs",
    "ws_projects",
    "ws_steps",
    "ws_documents",
    "ws_chunks",
    "ws_conversations",
    "ws_messages",
    "ws_runs",
    "ws_run_steps",
    "ws_citations",
    "ws_artifacts",
    "ws_decisions",
    "ws_tickets",
    "ws_participants",
    "ws_experiment_sessions",
    "ws_experiment_events",
    "ws_sus_responses",
    "ws_evaluations",
    "schema_migrations",
  ]) {
    const row = await one("SELECT to_regclass($1) AS name", [`public.${table}`]);
    if (!row?.name) throw new Error(`テーブルがありません: ${table}`);
    console.log(`OK table: ${table}`);
  }

  // マイグレーション（0012 以降）。将来の追加で壊れないよう下限で確認する。
  const migrations = await one("SELECT count(*)::int AS n FROM schema_migrations");
  if (migrations.n < 28) {
    throw new Error(`migrations: expected >= 28, got ${migrations.n}`);
  }
  console.log(`OK migrations: ${migrations.n} (>= 28)`);

  const migration12 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0012_workspace_core.sql"],
  );
  expect("0012 workspace core", migration12.n, 1);

  const migration13 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0013_workspace_tickets.sql"],
  );
  expect("0013 workspace tickets", migration13.n, 1);

  const migration14 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0014_workspace_pilot_flag.sql"],
  );
  expect("0014 workspace pilot flag", migration14.n, 1);

  const migration15 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0015_workspace_conversation_expert.sql"],
  );
  expect("0015 conversation expert", migration15.n, 1);

  const migration16 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0016_workspace_conversation_recent.sql"],
  );
  expect("0016 conversation recent", migration16.n, 1);

  const migration17 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0017_workspace_team_roles.sql"],
  );
  expect("0017 team roles", migration17.n, 1);

  const migration18 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0018_app_settings.sql"],
  );
  expect("0018 app settings", migration18.n, 1);

  const migration19 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0019_development_themes.sql"],
  );
  expect("0019 development themes", migration19.n, 1);

  const migration20 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0020_theme_openings.sql"],
  );
  expect("0020 theme openings", migration20.n, 1);

  const migration21 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0021_decision_options.sql"],
  );
  expect("0021 decision options", migration21.n, 1);

  const migration22 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0022_theme_steps.sql"],
  );
  expect("0022 theme steps", migration22.n, 1);

  const migration23 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0023_next_decision.sql"],
  );
  expect("0023 next decision", migration23.n, 1);

  const migration24 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0024_theme_ready_next.sql"],
  );
  expect("0024 theme ready next", migration24.n, 1);

  const migration25 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0025_speed_mode_messages.sql"],
  );
  expect("0025 speed mode messages", migration25.n, 1);

  const migration26 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0026_drop_speed_mode.sql"],
  );
  expect("0026 drop speed mode", migration26.n, 1);

  const migration27 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0027_batch_proposals.sql"],
  );
  expect("0027 batch proposals", migration27.n, 1);

  const migration28 = await one(
    "SELECT count(*)::int AS n FROM schema_migrations WHERE filename = $1",
    ["0028_project_files_approval.sql"],
  );
  expect("0028 project files approval", migration28.n, 1);

  // seed の主要データ
  const user = await one(
    "SELECT count(*)::int AS n FROM users WHERE id = $1",
    ["00000000-0000-4000-8000-000000000001"],
  );
  expect("seed user", user.n, 1);

  const specialists = await one(
    "SELECT count(*)::int AS n FROM specialists WHERE code IN ('pm','se','uiux','db','qa')",
  );
  expect("seed specialists", specialists.n, 5);

  const project = await one(
    "SELECT count(*)::int AS n FROM projects WHERE id = $1 AND deleted_at IS NULL",
    ["00000000-0000-4000-8000-000000000501"],
  );
  expect("seed project", project.n, 1);

  const phases = await one(
    "SELECT count(*)::int AS n FROM project_phases WHERE project_id = $1",
    ["00000000-0000-4000-8000-000000000501"],
  );
  expect("seed phases", phases.n, 5);

  const inProgress = await one(
    "SELECT count(*)::int AS n FROM project_phases WHERE project_id = $1 AND status = 'in_progress'",
    ["00000000-0000-4000-8000-000000000501"],
  );
  expect("one in_progress phase", inProgress.n, 1);

  const context = await one(
    "SELECT count(*)::int AS n FROM shared_context WHERE project_id = $1",
    ["00000000-0000-4000-8000-000000000501"],
  );
  expect("seed shared_context", context.n, 2);

  const chat = await one(
    "SELECT count(*)::int AS n FROM chats WHERE id = $1 AND project_id = $2",
    [
      "00000000-0000-4000-8000-000000000201",
      "00000000-0000-4000-8000-000000000501",
    ],
  );
  expect("seed chat project_id", chat.n, 1);

  const messages = await one(
    "SELECT count(*)::int AS n FROM messages WHERE chat_id = $1",
    ["00000000-0000-4000-8000-000000000201"],
  );
  expect("seed messages", messages.n, 2);

  const artifacts = await one(
    "SELECT count(*)::int AS n FROM artifacts WHERE chat_id = $1",
    ["00000000-0000-4000-8000-000000000201"],
  );
  expect("seed artifacts", artifacts.n, 1);

  // event_type の CHECK 制約
  const constraint = await one(
    "SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'event_logs_event_type_check'",
  );
  expect("event_type constraint", constraint.n, 1);

  console.log("DB check: OK");
} catch (err) {
  failed = true;
  console.error(`DB check: NG: ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}

if (failed) process.exitCode = 1;
