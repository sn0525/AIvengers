// GET /api/v1/specialists(api-design.md #21)
// 専門AIの一覧を返す。既定では is_active = true のものだけ。?includeInactive=true で全件。
// system_prompt はサーバー内部の設定なので、レスポンスには含めない。

import { NextResponse } from 'next/server';
import { ApiError } from '@/lib/api/errors';
import { handleRoute } from '@/lib/api/http';
import { query } from '@/lib/db';

type SpecialistRow = {
  id: string;
  code: string;
  name: string;
  role_description: string | null;
  personality: string | null;
  is_active: boolean;
  sort_order: number;
};

export async function GET(request: Request) {
  // request.url の参照は handleRoute の外で行う。
  // ビルド時の事前生成の中断(Next.js 内部の合図)を、handleRoute に捕まらせないため。
  const includeInactive =
    new URL(request.url).searchParams.get('includeInactive') === 'true';

  return handleRoute(async () => {
    let rows: SpecialistRow[];
    try {
      const result = await query<SpecialistRow>(
        `SELECT id, code, name, role_description, personality, is_active, sort_order
           FROM specialists
          WHERE $1::boolean OR is_active
          ORDER BY sort_order`,
        [includeInactive],
      );
      rows = result.rows;
    } catch (error) {
      // 詳しい原因はサーバーのログにだけ出し、画面には出さない。
      console.error('GET /api/v1/specialists に失敗しました', error);
      throw new ApiError(
        'DATABASE_ERROR',
        '専門AIの一覧を取得できませんでした。もう一度お試しください',
        500,
        { retryable: true },
      );
    }

    return NextResponse.json({
      items: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        roleDescription: row.role_description,
        personality: row.personality,
        isActive: row.is_active,
        sortOrder: row.sort_order,
      })),
    });
  });
}