import 'server-only';
import { query } from '@/lib/db';
import {
  embed,
  isEmbeddingConfigured,
} from './embedding.mjs';
import { searchChunks } from './rag-search.mjs';
import type {
  HybridSearchOutcome,
  RagSearchMode,
  RagSearchResult,
} from './rag-types';

export {
  buildSources,
  chunkDocument,
  citationCoverage,
  parseCitations,
  rrfFuse,
  truncateAtSentence,
} from './rag-core';
export {
  embed,
  getEmbeddingDimension,
  getEmbeddingModel,
  isEmbeddingConfigured,
} from './embedding.mjs';

type CountRow = {
  count: number;
};

async function countEmbeddedChunks(projectId: string): Promise<number> {
  const result = await query<CountRow>(
    `SELECT count(*)::int AS count
       FROM ws_chunks c
       JOIN ws_documents d ON d.id = c.document_id
      WHERE d.project_id = $1
        AND d.status = 'ready'
        AND c.embedding IS NOT NULL`,
    [projectId],
  );
  return result.rows[0]?.count ?? 0;
}

function toSearchResult(row: Record<string, unknown>): RagSearchResult | null {
  const chunkId = row.id;
  const documentId = row.document_id;
  const documentTitle = row.title;
  const heading = row.heading;
  const content = row.content;
  const score = row.score;

  if (
    typeof chunkId !== 'string' ||
    typeof documentId !== 'string' ||
    typeof documentTitle !== 'string' ||
    typeof heading !== 'string' ||
    typeof content !== 'string'
  ) {
    return null;
  }
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore)) return null;

  return {
    chunkId,
    documentId,
    documentTitle,
    heading,
    content,
    score: numericScore,
  };
}

/**
 * 埋め込みがある場合はベクトル検索、ない場合は語彙検索のみ。
 * 埋め込みの失敗は語彙検索にフォールバックし、呼び出し側ではチャットを止めない。
 */
export async function hybridSearch(
  projectId: string,
  queryText: string,
): Promise<HybridSearchOutcome> {
  const trimmed = queryText.trim();
  if (!trimmed) return { results: [], mode: 'none' };

  const embeddedChunks = await countEmbeddedChunks(projectId);
  let queryEmbedding: number[] | null = null;

  if (embeddedChunks > 0 && isEmbeddingConfigured()) {
    try {
      const [vector] = await embed([trimmed], 'query');
      queryEmbedding = vector ?? null;
    } catch (error) {
      console.error('workspace rag: query embedding failed', error);
    }
  }

  const rows = await searchChunks({
    queryFn: (text, params) =>
      query<Record<string, unknown>>(text, params),
    projectId,
    queryText: trimmed,
    queryEmbedding,
  });

  const results = rows.flatMap((row) => {
    const result = toSearchResult(row);
    return result ? [result] : [];
  });

  let mode: RagSearchMode = 'none';
  if (results.length > 0 || embeddedChunks > 0) {
    mode = queryEmbedding ? 'hybrid' : 'lexical';
  }

  return { results, mode };
}
