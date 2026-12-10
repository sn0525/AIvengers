import { connection, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  createDocument,
  getDocument,
  markDocumentFailed,
  replaceDocumentChunks,
} from '@/lib/workspace/documents-repository';
import { indexDocumentContent } from '@/lib/workspace/index-document';

const MAX_CONTENT_BYTES = 2 * 1024 * 1024;

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(['md', 'txt', 'paste']),
  content: z.string().min(1),
});

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET() {
  await connection();
  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const provider = process.env.EMBEDDING_PROVIDER?.trim() || 'local';
  const documents = context.documents;
  return NextResponse.json({
    documents,
    embedding: {
      provider,
      configured: provider.toLowerCase() !== 'none',
      totalChunkCount: documents.reduce(
        (sum, document) => sum + document.chunkCount,
        0,
      ),
      documentsWithEmbedding: documents.filter(
        (document) => document.hasEmbedding,
      ).length,
    },
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'リクエストの形式が正しくありません');
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'VALIDATION_ERROR', '入力内容を確認してください');
  }
  const input = parsed.data;
  if (Buffer.byteLength(input.content, 'utf8') > MAX_CONTENT_BYTES) {
    return jsonError(413, 'CONTENT_TOO_LARGE', '資料は 2MB 以内にしてください');
  }

  const context = await getWorkspaceContext();
  if (!context) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  let documentId: string | null = null;
  try {
    const document = await createDocument({
      projectId: context.project.id,
      title: input.title,
      kind: input.kind,
      content: input.content,
    });
    documentId = document.id;

    const indexed = await indexDocumentContent(input.content);
    if (indexed.embeddingError) {
      console.error(
        'workspace documents: embedding failed',
        indexed.embeddingError,
      );
    }
    await replaceDocumentChunks(
      document.id,
      indexed.chunks,
      input.content.length,
    );

    const updated = await getDocument(document.id, context.project.id);
    if (!updated) {
      throw new Error('資料の取得に失敗しました');
    }

    return NextResponse.json(
      {
        document: {
          id: updated.id,
          projectId: updated.projectId,
          title: updated.title,
          kind: updated.kind,
          charCount: updated.charCount,
          status: updated.status,
          chunkCount: indexed.chunks.length,
          hasEmbedding: indexed.embedded,
          createdAt: updated.createdAt,
        },
        chunkCount: indexed.chunks.length,
        embedded: indexed.embedded,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('workspace documents: create failed', error);
    if (documentId) {
      await markDocumentFailed(
        documentId,
        '資料の取り込みに失敗しました',
      ).catch(() => {});
    }
    return jsonError(
      500,
      'INTERNAL_ERROR',
      '資料を取り込めませんでした',
    );
  }
}
