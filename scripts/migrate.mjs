// マイグレーション実行スクリプト。db/migrations/*.sql を番号順に、未適用のものだけ流す。
// 使い方: npm run db:migrate / npm run db:migrate -- --seed
// 必要な環境変数: DATABASE_URL(例: postgres://user:password@localhost:5433/dbname)
// 追加の引数 --seed を付けると、適用後に db/seed/dev_seed.sql も流す(開発用)。

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "db", "migrations");
const seedFile = path.join(root, "db", "seed", "dev_seed.sql");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL が設定されていません。");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  // 適用済みの記録用テーブル
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   text        PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const applied = new Set(
    (await client.query("SELECT filename FROM schema_migrations")).rows.map((r) => r.filename),
  );

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    try {
      await client.query("BEGIN"); // 1ファイル=1トランザクション。失敗したら、そのファイルは全部やり直し
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`適用: ${file}`);
      count++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`失敗: ${file}\n${err.message}`);
      process.exitCode = 1;
      break;
    }
  }

  if (process.exitCode !== 1) {
    console.log(count === 0 ? "適用するマイグレーションはありません。" : `${count} 件を適用しました。`);
    if (process.argv.includes("--seed")) {
      try {
        await client.query("BEGIN");
        await client.query(await readFile(seedFile, "utf8"));
        await client.query("COMMIT");
        console.log("開発用の初期データを投入しました。");
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`初期データ投入に失敗: ${err.message}`);
        process.exitCode = 1;
      }
    }
  }
} finally {
  await client.end();
}
