import 'server-only';
import { chunkDocument } from './rag-core';
import { embed, isEmbeddingConfigured } from './embedding.mjs';
import type { DocumentChunkInput } from './documents-repository';

export type IndexDocumentResult = {
  chunks: DocumentChunkInput[];
  embedded: boolean;
  embeddingError: string | null;
};

export async function indexDocumentContent(
  content: string,
): Promise<IndexDocumentResult> {
  const chunks: DocumentChunkInput[] = chunkDocument(content).map(
    (chunk) => ({
      ordinal: chunk.ordinal,
      heading: chunk.heading,
      content: chunk.content,
      charCount: chunk.charCount,
      embedding: null,
    }),
  );

  if (chunks.length === 0 || !isEmbeddingConfigured()) {
    return { chunks, embedded: false, embeddingError: null };
  }

  try {
    const vectors = await embed(
      chunks.map((chunk) => chunk.content),
      'passage',
    );
    if (vectors.length !== chunks.length) {
      throw new Error('埋め込みの件数がチャンク数と一致しません');
    }
    chunks.forEach((chunk, index) => {
      chunk.embedding = vectors[index] ?? null;
    });
    return { chunks, embedded: true, embeddingError: null };
  } catch (error) {
    return {
      chunks,
      embedded: false,
      embeddingError:
        error instanceof Error ? error.message : '埋め込みに失敗しました',
    };
  }
}
