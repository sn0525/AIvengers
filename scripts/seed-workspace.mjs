// ws_ テーブルの研究用シード。何度実行しても重複しない。
// 使い方: npm run db:seed:workspace
// 必要な環境変数: DATABASE_URL（.env から --env-file で読み込む）
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(root, "fixtures", "order-system-spec.md");
const projectName = "AIvengers";
const projectDescription = "複数の専門 AI と要件を検討する卒業研究プロジェクト";

const steps = [
  { ordinal: 1, name: "背景整理", status: "done" },
  { ordinal: 2, name: "要件定義", status: "active" },
  { ordinal: 3, name: "設計レビュー", status: "todo" },
  { ordinal: 4, name: "実装・検証", status: "todo" },
  { ordinal: 5, name: "評価", status: "todo" },
];

const decisions = [
  {
    code: "D-01",
    body: "条件は被験者内比較とする",
    rationale: "個人差の影響を抑えるため",
    status: "agreed",
  },
  {
    code: "D-02",
    body: "質問本文は保存しない",
    rationale: "プライバシー保護のため",
    status: "agreed",
  },
];

function chunkMarkdown(markdown) {
  const chunks = [];
  let heading = "";
  let lines = [];
  let inFence = false;
  let ordinal = 0;

  const flush = () => {
    const content = lines.join("\n").trim();
    if (!content) return;
    ordinal += 1;
    chunks.push({
      ordinal,
      heading,
      content,
      charCount: content.length,
    });
    lines = [];
  };

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }
    const match = inFence ? null : /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (match) {
      flush();
      heading = match[2].trim();
      lines = [line];
      continue;
    }
    lines.push(line);
  }
  flush();
  return chunks;
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL が設定されていません。");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
let inTransaction = false;

try {
  await client.connect();

  const table = await client.query(
    "SELECT to_regclass('public.ws_projects') AS name",
  );
  if (!table.rows[0]?.name) {
    throw new Error(
      "ws_projects がありません。先に npm run db:migrate を実行してください",
    );
  }

  await client.query("BEGIN");
  inTransaction = true;

  // 並行実行でもプロジェクト・資料が重複しないようにシードを直列化する。
  await client.query("SELECT pg_advisory_xact_lock(1200, 12)");

  await client.query(
    `INSERT INTO ws_projects (name, description)
     SELECT $1, $2
     WHERE NOT EXISTS (SELECT 1 FROM ws_projects WHERE name = $1)`,
    [projectName, projectDescription],
  );
  const projectResult = await client.query(
    `SELECT id FROM ws_projects
      WHERE name = $1
      ORDER BY created_at, id
      LIMIT 1`,
    [projectName],
  );
  const projectId = projectResult.rows[0]?.id;
  if (!projectId) {
    throw new Error("ws_projects の取得に失敗しました");
  }

  for (const step of steps) {
    await client.query(
      `INSERT INTO ws_steps
         (project_id, ordinal, name, status, started_at, completed_at)
       VALUES
         ($1, $2, $3, $4,
          CASE WHEN $4 IN ('done', 'active') THEN now() ELSE NULL END,
          CASE WHEN $4 = 'done' THEN now() ELSE NULL END)
       ON CONFLICT DO NOTHING`,
      [projectId, step.ordinal, step.name, step.status],
    );
  }

  const markdown = await readFile(fixturePath, "utf8");
  const titleMatch = /^#\s+(.+?)\s*$/m.exec(markdown);
  const documentTitle = titleMatch?.[1]?.trim() ?? "order-system-spec.md";

  await client.query(
    `INSERT INTO ws_documents
       (project_id, title, kind, content, char_count, status)
     SELECT $1, $2, 'md', $3, $4, 'ready'
      WHERE NOT EXISTS (
        SELECT 1 FROM ws_documents WHERE project_id = $1 AND title = $2
      )`,
    [projectId, documentTitle, markdown, markdown.length],
  );
  const documentResult = await client.query(
    `SELECT id FROM ws_documents
      WHERE project_id = $1 AND title = $2
      ORDER BY created_at, id
      LIMIT 1`,
    [projectId, documentTitle],
  );
  const documentId = documentResult.rows[0]?.id;
  if (!documentId) {
    throw new Error("ws_documents の取得に失敗しました");
  }

  for (const chunk of chunkMarkdown(markdown)) {
    await client.query(
      `INSERT INTO ws_chunks
         (document_id, ordinal, heading, content, char_count)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [
        documentId,
        chunk.ordinal,
        chunk.heading,
        chunk.content,
        chunk.charCount,
      ],
    );
  }

  for (const decision of decisions) {
    await client.query(
      `INSERT INTO ws_decisions
         (project_id, code, body, rationale, status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [
        projectId,
        decision.code,
        decision.body,
        decision.rationale,
        decision.status,
      ],
    );
  }

  await client.query("COMMIT");
  inTransaction = false;

  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM ws_projects WHERE name = $1) AS projects,
       (SELECT count(*)::int FROM ws_steps WHERE project_id = $2) AS steps,
       (SELECT count(*)::int FROM ws_documents WHERE project_id = $2) AS documents,
       (SELECT count(*)::int FROM ws_chunks WHERE document_id = $3) AS chunks,
       (SELECT count(*)::int FROM ws_decisions WHERE project_id = $2) AS decisions`,
    [projectName, projectId, documentId],
  );
  const result = counts.rows[0];
  console.log(
    `ws_projects: ${result.projects} / ws_steps: ${result.steps} / ws_documents: ${result.documents} / ws_chunks: ${result.chunks} / ws_decisions: ${result.decisions}`,
  );
  console.log("ws seed: OK");
} catch (error) {
  if (inTransaction) {
    await client.query("ROLLBACK").catch(() => {});
  }
  console.error(`ws seed: NG: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
