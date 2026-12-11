export const HYBRID_SEARCH_SQL: string;

export function searchChunks(input: {
  queryFn: (
    text: string,
    params: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>> }>;
  projectId: string;
  queryText: string;
  queryEmbedding: number[] | null;
  limit?: number;
}): Promise<Array<Record<string, unknown>>>;
