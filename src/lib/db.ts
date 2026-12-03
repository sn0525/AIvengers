// src/lib/db.ts
// PostgreSQL への接続(サーバー側だけで使う)。画面(クライアント)からは import しないこと。
// 接続先は環境変数 DATABASE_URL から読む。コードに直書きしない(#1784, #1813)。

import { Pool } from 'pg';

// 開発中は、ファイルを保存するたびにモジュールが読み込み直される。
// そのたびに接続を作らないよう、globalThis に1つだけ持たせる。
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL が設定されていません');
    }
    globalForPg.pgPool = new Pool({ connectionString, max: 5 });
  }
  return globalForPg.pgPool;
}