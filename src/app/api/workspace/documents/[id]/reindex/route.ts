import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import {
  getDocument,
  replaceDocumentChunks,
} from '@/lib/workspace/documents-repository';
import { indexDocumentContent } from '@/lib/workspace/index-document';

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) {
    return jsonError(404, 'NOT_FOUND', '資料が見つかりません');
  }

  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return jsonError(404, 'NOT_FOUND', 'プロジェクトが見つかりません');
  }

  const document = await getDocument(id, workspace.project.id);
  if (!document) {
    return jsonError(404, 'NOT_FOUND', '資料が見つかりません');
  }

  try {
    const indexed = await indexDocumentContent(document.content);
    if (indexed.embeddingError) {
      console.error(
        'workspace documents: reindex embedding failed',
        indexed.embeddingError,
      );
    }
    await replaceDocumentChunks(id, indexed.chunks, document.content.length);

    return NextResponse.json({
      document: {
        id: document.id,
        projectId: document.projectId,
        title: document.title,
        kind: document.kind,
        charCount: document.content.length,
        status: 'ready',
        chunkCount: indexed.chunks.length,
        hasEmbedding: indexed.embedded,
        createdAt: document.createdAt,
      },
      chunkCount: indexed.chunks.length,
      embedded: indexed.embedded,
    });
  } catch (error) {
    console.error('workspace documents: reindex failed', error);
    return jsonError(500, 'INTERNAL_ERROR', '再インデックスに失敗しました');
  }
}
