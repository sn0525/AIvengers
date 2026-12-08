import { chunkDocument } from './chunking.mjs';
import type {
  RagSearchResult,
  RagSource,
  WorkspaceCoverage,
} from './rag-types';

export { chunkDocument };

const SOURCE_CONTENT_MAX = 1000;
const SOURCE_TOTAL_MAX = 6000;
const QUOTE_MAX = 160;

/**
 * 文境界を優先して maxLength 以内に切り詰める。
 */
export function truncateAtSentence(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  if (maxLength <= 1) return text.slice(0, maxLength);

  const head = text.slice(0, maxLength - 1);
  const marks = ['。', '！', '？', '!', '?', '\n'];
  let boundary = -1;
  for (const mark of marks) {
    const index = head.lastIndexOf(mark);
    if (index > boundary) boundary = index;
  }
  if (boundary >= Math.floor(maxLength * 0.6)) {
    return `${head.slice(0, boundary + 1)}…`;
  }
  return `${head}…`;
}

/**
 * ベクトル検索と語彙検索の順位を RRF（k=60）で統合する。
 * SQL 側と同じ式をテストで検証するための純粋関数。
 */
export function rrfFuse(
  vectorIds: readonly string[],
  lexicalIds: readonly string[],
  k = 60,
): Map<string, number> {
  const scores = new Map<string, number>();
  const append = (ids: readonly string[]) => {
    ids.forEach((id, index) => {
      const rank = index + 1;
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank));
    });
  };
  append(vectorIds);
  append(lexicalIds);
  return scores;
}

/**
 * [n] を抽出し、1〜sourceCount の範囲外を捨てる。
 */
export function parseCitations(
  content: string,
  sourceCount: number,
): { markers: number[]; invalidCitationCount: number } {
  const markers: number[] = [];
  const seen = new Set<number>();
  let invalidCitationCount = 0;

  for (const match of content.matchAll(/\[(\d+)\]/g)) {
    const marker = Number(match[1]);
    if (!Number.isInteger(marker) || marker < 1 || marker > sourceCount) {
      invalidCitationCount += 1;
      continue;
    }
    if (!seen.has(marker)) {
      seen.add(marker);
      markers.push(marker);
    }
  }

  return { markers, invalidCitationCount };
}

/**
 * 回答の文単位カバレッジ。引用番号の有効性は parseCitations で別途検証する。
 */
export function citationCoverage(
  content: string,
  validMarkers?: ReadonlySet<number>,
): WorkspaceCoverage {
  const sentences = content
    .split(/(?<=[。！？])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 10);
  const citedClaims = sentences.filter((sentence) => {
    for (const match of sentence.matchAll(/\[(\d+)\]/g)) {
      const marker = Number(match[1]);
      if (!validMarkers || validMarkers.has(marker)) return true;
    }
    return false;
  }).length;
  const uncitedClaims = sentences.length - citedClaims;

  return {
    ratio: sentences.length > 0 ? citedClaims / sentences.length : 0,
    citedClaims,
    uncitedClaims,
    sentenceCount: sentences.length,
  };
}

/**
 * 検索結果を、プロンプト用の sources と引用番号に変換する。
 * 合計 6,000 字を超える下位チャンクは落とす。
 */
export function buildSources(
  results: readonly RagSearchResult[],
  totalMax = SOURCE_TOTAL_MAX,
): RagSource[] {
  const sources: RagSource[] = [];
  let total = 0;

  for (const result of results) {
    const content = truncateAtSentence(
      result.content.trim(),
      SOURCE_CONTENT_MAX,
    );
    if (!content) continue;
    if (sources.length > 0 && total + content.length > totalMax) break;

    const marker = sources.length + 1;
    sources.push({
      ...result,
      marker,
      rank: marker,
      content,
      quote: truncateAtSentence(result.content.trim(), QUOTE_MAX),
    });
    total += content.length;
    if (sources.length >= 6) break;
  }

  return sources;
}
