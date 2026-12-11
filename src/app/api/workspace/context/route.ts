import { connection, NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspace/repository';

export async function GET() {
  // cacheComponents 有効時は route segment config の dynamic が使えないため、
  // connection() でリクエスト時の実行を保証する。
  await connection();

  try {
    const context = await getWorkspaceContext();
    if (!context) {
      return NextResponse.json(
        {
          error: {
            code: 'NOT_FOUND',
            message: 'プロジェクトが見つかりません',
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json(context);
  } catch (error) {
    console.error('workspace context: failed', error);
    return NextResponse.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'サーバー内部でエラーが発生しました',
        },
      },
      { status: 500 },
    );
  }
}
