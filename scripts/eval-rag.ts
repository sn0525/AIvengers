import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { embed } from '../src/lib/workspace/embedding.mjs';
import { searchChunks } from '../src/lib/workspace/rag-search.mjs';

type EvalCase = {
  id: string;
  question: string;
  expectedKeywords: string[];
  expectedHeading: string;
};

type EvalSet = {
  cases: EvalCase[];
};

function parseEvalSet(value: unknown): EvalSet {
  if (typeof value !== 'object' || value === null) {
    throw new Error('eval-rag.json の形式が正しくありません');
  }
  const cases = (value as { cases?: unknown }).cases;
  if (!Array.isArray(cases)) {
    throw new Error('eval-rag.json に cases がありません');
  }
  const parsed = cases.flatMap((item): EvalCase[] => {
    if (typeof item !== 'object' || item === null) return [];
    const record = item as Record<string, unknown>;
    if (
      typeof record.id !== 'string' ||
      typeof record.question !== 'string' ||
      !Array.isArray(record.expectedKeywords) ||
      !record.expectedKeywords.every(
        (keyword) => typeof keyword === 'string',
      ) ||
      typeof record.expectedHeading !== 'string'
    ) {
      return [];
    }
    return [
      {
        id: record.id,
        question: record.question,
        expectedKeywords: record.expectedKeywords,
        expectedHeading: record.expectedHeading,
      },
    ];
  });
  if (parsed.length === 0) {
    throw new Error('eval-rag.json のケースが空です');
  }
  return { cases: parsed };
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL が設定されていません。');
  process.exit(1);
}

const raw = await readFile(
  new URL('../fixtures/eval-rag.json', import.meta.url),
  'utf8',
);
const evalSet = parseEvalSet(JSON.parse(raw) as unknown);
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
});

try {
  await client.connect();
  const projectResult = await client.query<{ id: string }>(
    `SELECT id FROM ws_projects ORDER BY created_at, id LIMIT 1`,
  );
  const projectId = projectResult.rows[0]?.id;
  if (!projectId) throw new Error('ws_projects が空です');

  const queryFn = async (text: string, params: unknown[]) => {
    const result = await client.query<Record<string, unknown>>(text, params);
    return { rows: result.rows };
  };

  let hits = 0;
  for (const testCase of evalSet.cases) {
    const [vector] = await embed([testCase.question], 'query');
    if (!vector) throw new Error('クエリ埋め込みが空です');

    const rows = await searchChunks({
      queryFn,
      projectId,
      queryText: testCase.question,
      queryEmbedding: vector,
    });
    const hit = rows.some((row) => {
      const heading = typeof row.heading === 'string' ? row.heading : '';
      const content = typeof row.content === 'string' ? row.content : '';
      if (heading.includes(testCase.expectedHeading)) return true;
      const matched = testCase.expectedKeywords.filter(
        (keyword) =>
          content.includes(keyword) || heading.includes(keyword),
      ).length;
      return matched >= Math.min(2, testCase.expectedKeywords.length);
    });
    if (hit) hits += 1;
    console.log(`${testCase.id}: ${hit ? 'hit' : 'miss'}`);
  }

  const total = evalSet.cases.length;
  const hitAt6 = hits / total;
  console.log(`hit@6: ${hitAt6.toFixed(3)} (${hits}/${total})`);
  if (hitAt6 < 0.8) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error(
    'eval-rag: NG:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
