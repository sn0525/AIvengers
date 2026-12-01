# AIvengers

複数の専門AIによるシステム開発学習支援システム（卒業研究）

## メンバー（でか☆つよ）

| 名前 | 役割 | 対応する専門AI | GitHub |
|---|---|---|---|
| 永田 真之将 | リーダー / 進行管理 | PM AI | sn0525 |
| 山口 丈一郎 | 設計・AI連携 | SE AI | JOuoww |
| 大久保 杜亮 | データ設計 | DB AI | ookubo0001 |
| 河野 彩名 | 画面設計・テスト | UI/UX AI ＋ QA AI | Banana1657 |

## 開発環境

- Node.js **24.22.2**（Voltaで固定。`.nvmrc` は `24`）
- Next.js 16.4.5 / React 19.3.0 / TypeScript 5
- Tailwind CSS 4 / ESLint 9
- PostgreSQL 17 + pgvector（Docker Compose）
- 詳細：[docs/setup.md](docs/setup.md)

## ブランチ運用

| ブランチ | 用途 | 直接push |
|---|---|---|
| `main` | 統合ブランチ。常に動く状態を保つ | ❌ 禁止 |
| 個人ブランチ | 各自の作業場所（`永田` `大久保` `kawano` `JO`） | ✅ 可 |
| `fix/*` / `docs/*` | 一時的な修正・ドキュメント | ✅ 可 |

### 開発の流れ

1. `main` を最新にする（`git checkout main && git pull`）
2. 自分のブランチに切り替えて main を取り込む（`git merge origin/main`）
3. 作業してコミット
4. 個人ブランチを push する
5. `main` へ **Pull Request** を出す
6. **他の1人以上がレビュー**してからマージ

### PRのルール

- マージ前に `npm run build` が通ることを確認する
- 関連するチケット番号を本文に書く（例：`#1770`）
- **PRは作った日にレビュー依頼を出す**（放置しない）
- 修正後の再レビューを省略しない（`CHANGES_REQUESTED` のままマージしない）

## データベース

PostgreSQL 17 + pgvector を Docker Compose で起動します。起動手順と確認方法は [docs/setup.md](docs/setup.md) を参照してください。

> `docker-compose.yml` と `.env.example` は #1774 で整備中です。統合後に利用できます。

## コミットメッセージ

```
feat: 新機能の追加
fix: 不具合の修正
docs: ドキュメントのみの変更
chore: 設定・ツール類の変更
```

## 触ってはいけないもの

- `.env` / `.env.local`（APIキーなどの秘密情報）
- `node_modules/`（コミットしない）
- `package-lock.json` の無関係な差分
