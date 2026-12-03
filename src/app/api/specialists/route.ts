// GET /api/specialists
// 専門AIの一覧を返す。選択肢に出すもの(is_active)だけを、並び順(sort_order)で返す。
// system_prompt などの内部情報は返さない。
// エラーは詳細設計書の共通形式({ error: { code, message, retryable } })で返す。

import { getPool } from '../../../lib/db';

type SpecialistRow = {
  id: string;
  code: string;
  name: string;
  role_description: string | null;
};

export async function GET() {
  try {
    const { rows } = await getPool().query<SpecialistRow>(
      `SELECT id, code, name, role_description
         FROM specialists
        WHERE is_active
        ORDER BY sort_order`,
    );

    return Response.json({
      specialists: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        roleDescription: row.role_description,
      })),
    });
  } catch (e) {
    // 詳しい原因はサーバーのログにだけ出し、画面には出さない。
    console.error('GET /api/specialists に失敗しました', e);
    return Response.json(
      {
        error: {
          code: 'DB_ERROR',
          message: '専門AIの一覧を取得できませんでした。もう一度お試しください',
          retryable: true,
        },
      },
      { status: 500 },
    );
  }
}