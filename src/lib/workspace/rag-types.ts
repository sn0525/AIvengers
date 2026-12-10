export type RagSearchMode = 'hybrid' | 'lexical' | 'none';

export type RagSearchResult = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  heading: string;
  content: string;
  score: number;
};

export type RagSource = RagSearchResult & {
  marker: number;
  rank: number;
  quote: string;
};

export type WorkspaceCitation = {
  id: string;
  marker: number;
  chunkId: string | null;
  documentId: string | null;
  documentTitle: string;
  heading: string;
  quote: string;
  score: number;
  rank: number;
};

export type WorkspaceCoverage = {
  ratio: number;
  citedClaims: number;
  uncitedClaims: number;
  sentenceCount: number;
};

export type HybridSearchOutcome = {
  results: RagSearchResult[];
  mode: RagSearchMode;
};
