# データベース(#1783)

PostgreSQL 17 + pgvector。ORMは使わず、SQLのマイグレーションで管理する。
テーブルの設計は #1778 の「テーブル設計 手順書」と、そのコメントの判断ポイントの案に沿っている。

## ファイル構成

| パス | 内容 |
| --- | --- |
| `db/migrations/0001〜0011_*.sql` | テーブルを作るSQL(番号順に適用) |
| `db/seed/dev_seed.sql` | 開発用の初期データ(動作確認用) |
| `scripts/migrate.mjs` | 未適用のマイグレーションだけを順に流す |
| `scripts/check-db.mjs` | テーブル・seed・制約の確認 |

## テーブル(作る順)

users → specialists → chats → messages → artifacts → event_logs
→ projects（0008）→ project_phases（0009）→ shared_context（0010）
→ chats.project_id（0011）

## 実行方法

1. `npm ci`(初回のみ)
2. プロジェクト直下の `.env` に接続先を書く(`.env` は Git に入れない)
   ```
   DATABASE_URL=postgresql://aivengers:aivengers_dev_pw@localhost:5433/aivengers
   ```
   Docker ComposeのDBは `DB_PORT` の既定値が **5433** です（5432ではありません）。
3. 実行する
   ```bash
   npm run db:migrate              # テーブルだけ作る
   npm run db:migrate -- --seed    # 開発用データも入れる
   ```
   適用済みのファイルは `schema_migrations` テーブルに記録され、2回目以降は流れない。

## 確認方法

```bash
npm run db:check
```

テーブル、seed、工程の「進行中は1つだけ」制約、event_type制約を確認します。

## 開発中にやり直したいとき

Docker のデータごと消して作り直すのが簡単(開発環境のみ)。
```
docker compose down -v
docker compose up -d
```

## 運用ルール

- 流したマイグレーションのファイルは書き換えない。変更は新しい番号のファイル(`0012_*.sql` など)で足す。
- event_logs は、`src/lib/logger.ts` の項目に合わせている(#1827)。`event_type` の値は `EVENT` と同じ5種類に制限している(0007)。

## ログをDBに入れるときの注意(logger.ts との違い)

- logger.ts は、`step` や `specialist` が空のとき空文字、`prompt_length` が空のとき `''` を持つ。DBに入れるときは、空文字を NULL にして渡す。
- `log_id` はブラウザごとの連番なので、DBの `log_id` とは別物。DBには送らず、DB側で採番する。
- `session_id` は、保存に失敗したとき `s_unknown` になる。これを使ったログは、複数の人のものが混ざる。

## 確認済みの点

- PostgreSQL 17（`pgvector/pgvector:pg17`）で、0001〜0011 の適用、`--seed` の投入、`npm run db:check`、再実行時に「適用するマイグレーションはありません」になるところまで確認済み（2026-12-03）。
- `users` 1件、`specialists` 5件、`projects` 1件、`project_phases` 5件、`shared_context` 2件、`chats` 1件、`messages` 2件、`artifacts` 1件が入る。
- `chats.project_id` がseedのプロジェクトに紐付く。
- 同時に `in_progress` にできる工程は1つ（部分UNIQUE索引）。
- `event_logs.event_type` は5種類（session_start / step_enter / step_exit / question / session_end）以外を拒否する。

## 未確定の点

- 判断ポイントの結論(UUID、論理削除、specialists・event_logs を別テーブルにする、など)は、チームの確認前の案。
- pgvector の拡張(`CREATE EXTENSION vector`)は、今のテーブルでは使わないため入れていない。ベクトル検索を使うことになったら、別のマイグレーションで足す。
