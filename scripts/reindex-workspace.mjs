// 既存の ws_documents を再チャンク・再埋め込みする。
// 埋め込みに失敗しても embedding NULL のまま語彙検索で使える。
import pg from 'pg';
import { chunkDocument } from '../src/lib/workspace/chunking.mjs';
import {
  embed,
  isEmbeddingConfigured,
} from '../src/lib/workspace/embedding.mjs';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL が設定されていません。');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
let embeddingAvailable = isEmbeddingConfigured();
let failedDocuments = 0;

try {
  await client.connect();
  const documents = await client.query(
    `SELECT id, title, content
       FROM ws_documents
      ORDER BY created_at, id`,
  );

  if (documents.rows.length === 0) {
    console.log('ws_documents: 0 件（再インデックス対象なし）');
  }

  for (const document of documents.rows) {
    const chunks = chunkDocument(document.content);
    let embedded = false;
    let embeddings = chunks.map(() => null);

    if (embeddingAvailable && chunks.length > 0) {
      try {
        embeddings = await embed(
          chunks.map((chunk) => chunk.content),
          'passage',
        );
        embedded = embeddings.length === chunks.length;
      } catch (error) {
        embeddingAvailable = false;
        console.error(
          `embedding skipped (${document.id}):`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM ws_chunks WHERE document_id = $1', [
        document.id,
      ]);
      for (let index = 0; index < chunks.length; index += 1) {
        const chunk = chunks[index];
        const vector = embedded ? embeddings[index] : null;
        await client.query(
          `INSERT INTO ws_chunks
             (document_id, ordinal, heading, content, char_count, embedding)
           VALUES ($1, $2, $3, $4, $5, $6::vector)`,
          [
            document.id,
            chunk.ordinal,
            chunk.heading,
            chunk.content,
            chunk.charCount,
            vector ? JSON.stringify(vector) : null,
          ],
        );
      }
      await client.query(
        `UPDATE ws_documents
            SET status = 'ready',
                error = NULL,
                char_count = $2
          WHERE id = $1`,
        [document.id, document.content.length],
      );
      await client.query('COMMIT');
      console.log(
        `reindexed ${document.id}: chunks=${chunks.length} embedded=${embedded}`,
      );
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      failedDocuments += 1;
      console.error(
        `reindex failed (${document.id}):`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  console.log(
    `ws reindex: documents=${documents.rows.length} failed=${failedDocuments} embedding=${embeddingAvailable ? 'on' : 'off'}`,
  );
  if (failedDocuments > 0) process.exitCode = 1;
} catch (error) {
  console.error(
    'ws reindex: NG:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
