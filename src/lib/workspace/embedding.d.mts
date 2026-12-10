export type EmbeddingKind = 'query' | 'passage';

export function isEmbeddingConfigured(): boolean;
export function getEmbeddingModel(): string;
export function getEmbeddingDimension(): number;
export function embed(
  texts: string[],
  kind: EmbeddingKind,
): Promise<number[][]>;
