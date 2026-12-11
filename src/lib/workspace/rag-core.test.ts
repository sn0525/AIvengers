import { describe, expect, it } from 'vitest';
import {
  buildSources,
  chunkDocument,
  citationCoverage,
  parseCitations,
  rrfFuse,
} from './rag-core';
import type { RagSearchResult } from './rag-types';

describe('chunkDocument', () => {
  it('keeps the h1 > h2 > h3 heading path', () => {
    const chunks = chunkDocument(
      '# 全体\n\n## 章\n\n### 節\n\nこれは節の本文です。検索に使う十分な長さの文章をここに置きます。さらに検索精度を確認するための文章を追加します。',
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0].heading).toBe('全体 > 章 > 節');
    expect(chunks[0].content).toContain('### 節');
  });

  it('splits long prose with an 80-character overlap', () => {
    const first = `${'あ'.repeat(500)}。`;
    const second = `${'い'.repeat(500)}。`;
    const chunks = chunkDocument(
      `# 長文\n\n${first}\n\n${second}`,
    );

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].content.length).toBeLessThanOrEqual(900);
    expect(chunks[1].content.length).toBeLessThanOrEqual(900);
    expect(chunks[1].content).toContain(first.slice(-80));
  });

  it('does not split a code block or a table', () => {
    const codeLines = Array.from(
      { length: 80 },
      (_, index) => `const value${index} = ${index};`,
    );
    const code = ['```ts', ...codeLines, '```'].join('\n');
    const tableRows = Array.from(
      { length: 60 },
      (_, index) => `| row${index} | ${index} |`,
    );
    const table = [
      '| name | value |',
      '| --- | --- |',
      ...tableRows,
    ].join('\n');

    const chunks = chunkDocument(
      `# コード\n\n${code}\n\n## 表\n\n${table}`,
    );
    const codeChunk = chunks.find((chunk) =>
      chunk.content.includes('const value79 = 79;'),
    );
    const tableChunk = chunks.find((chunk) =>
      chunk.content.includes('| row59 | 59 |'),
    );

    expect(codeChunk?.content).toContain('```ts');
    expect(codeChunk?.content).toContain('```');
    expect(tableChunk?.content).toContain('| name | value |');
  });

  it('returns no chunks for empty markdown', () => {
    expect(chunkDocument('   ')).toEqual([]);
  });
});

describe('rrfFuse', () => {
  it('boosts chunks that appear in both rankings', () => {
    const scores = rrfFuse(['a', 'b'], ['b', 'c']);
    expect((scores.get('b') ?? 0) > (scores.get('a') ?? 0)).toBe(true);
    expect((scores.get('b') ?? 0) > (scores.get('c') ?? 0)).toBe(true);
    expect(scores.get('a')).toBeCloseTo(1 / 61, 10);
    expect(scores.get('c')).toBeCloseTo(1 / 62, 10);
    expect(scores.get('b')).toBeCloseTo(1 / 62 + 1 / 61, 10);
  });
});

describe('parseCitations', () => {
  it('keeps valid unique markers and drops out-of-range markers', () => {
    const parsed = parseCitations('A[1] B[3] C[1] D[0] E[5]', 3);
    expect(parsed.markers).toEqual([1, 3]);
    expect(parsed.invalidCitationCount).toBe(2);
  });

  it('drops all markers when there are no sources', () => {
    expect(parseCitations('A[1] B[2]', 0)).toEqual({
      markers: [],
      invalidCitationCount: 2,
    });
  });
});

describe('citationCoverage', () => {
  it('counts sentences with a citation marker', () => {
    const coverage = citationCoverage(
      'これは引用のある文です[1]。これは引用のない文です。これは二つ目の引用です[2]。',
    );
    expect(coverage.sentenceCount).toBe(3);
    expect(coverage.citedClaims).toBe(2);
    expect(coverage.uncitedClaims).toBe(1);
    expect(coverage.ratio).toBeCloseTo(2 / 3, 10);
  });

  it('counts only valid markers when a valid set is provided', () => {
    const coverage = citationCoverage(
      'これは有効な引用を含む十分に長い文です[1]。これは範囲外の引用を含む十分に長い文です[9]。これは引用を含まない十分に長い文です。',
      new Set([1]),
    );
    expect(coverage.citedClaims).toBe(1);
    expect(coverage.uncitedClaims).toBe(2);
  });

  it('returns zero for empty content', () => {
    expect(citationCoverage('')).toEqual({
      ratio: 0,
      citedClaims: 0,
      uncitedClaims: 0,
      sentenceCount: 0,
    });
  });
});

describe('buildSources', () => {
  const results: RagSearchResult[] = [
    {
      chunkId: 'chunk-1',
      documentId: 'doc-1',
      documentTitle: '資料 A',
      heading: '1. 章',
      content: 'あ'.repeat(1500),
      score: 0.03,
    },
    {
      chunkId: 'chunk-2',
      documentId: 'doc-2',
      documentTitle: '資料 B',
      heading: '2. 章',
      content: '短い原文です。',
      score: 0.02,
    },
    {
      chunkId: 'chunk-3',
      documentId: 'doc-3',
      documentTitle: '資料 C',
      heading: '3. 章',
      content: '',
      score: 0.01,
    },
  ];

  it('assigns 1-based markers and truncates content/quote', () => {
    const sources = buildSources(results);
    expect(sources).toHaveLength(2);
    expect(sources[0].marker).toBe(1);
    expect(sources[1].marker).toBe(2);
    expect(sources[0].content.length).toBeLessThanOrEqual(1000);
    expect(sources[0].quote.length).toBeLessThanOrEqual(160);
    expect(sources[1].content).toBe('短い原文です。');
  });

  it('caps total source content at 6,000 characters', () => {
    const many = Array.from({ length: 8 }, (_, index) => ({
      chunkId: `chunk-${index}`,
      documentId: `doc-${index}`,
      documentTitle: `資料 ${index}`,
      heading: `${index}. 章`,
      content: 'あ'.repeat(1000),
      score: 0.1,
    }));
    const sources = buildSources(many);
    const total = sources.reduce(
      (sum, source) => sum + source.content.length,
      0,
    );
    expect(total).toBeLessThanOrEqual(6000);
    expect(sources.length).toBeLessThanOrEqual(6);
  });
});
