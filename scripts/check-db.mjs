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
    "schema_migrations",
  ]) {
    const row = await one("SELECT to_regclass($1) AS name", [`public.${table}`]);
    if (!row?.name) throw new Error(`テーブルがありません: ${table}`);
    console.log(`OK table: ${table}`);
  }

  // マイグレーション（0001〜0011）
  const migrations = await one("SELECT count(*)::int AS n FROM schema_migrations");
  expect("migrations", migrations.n, 11);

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
