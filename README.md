# AIvengers
# Aivengers Python試作（prototype/python）

チケット #1778（テーブル設計）・#1784（AI API接続テスト）の検証用に作った、**ローカル実験用の試作**です。

複数の専門AIによるシステム開発学習支援システム（卒業研究）
## 1. 位置づけ

- 本番の構成は **Next.js + TypeScript**（#1770）です。このフォルダのPythonサーバ（`server.py` / `ai_client.py`）は、それとは**別の実装**で、本体ではありません。
- 役割は「テーブル設計・AI呼び出し・工程飛ばし警告などの動作を、すぐ動かして確かめること」です。確認できた内容は、Next.js側へ移植します。
- そのため `prototype/python/` に隔離しています。リポジトリ直下には置きません。
- ※試作として残すか、本番Backendにするか（技術スタックを変えるか）は、チームで決定してください。決まったらこのREADMEを更新します。

## メンバー（でか☆つよ）
## 2. DB

- この試作は **SQLite専用** です（`schema.sql`、`server.py` の `db()` / `INSERT OR IGNORE` / `datetime('now','localtime')` など）。
- プロジェクトの本番DBは PostgreSQL 17 + pgvector（#1774）です。**本番DBには未対応**です。
- `schema_postgres.sql` は構造を写した参考用で、**未検証・未適用**です（`server.py` はこれを使いません）。PostgreSQLに合わせるなら、接続処理、`INSERT OR IGNORE`（→ `ON CONFLICT DO NOTHING`）、日時関数の修正が必要です。

| 名前 | 役割 | 対応する専門AI | GitHub |
|---|---|---|---|
| 永田 真之将 | リーダー / 進行管理 | PM AI | sn0525 |
| 山口 丈一郎 | 設計・AI連携 | SE AI | JOuoww |
| 大久保 杜亮 | データ設計 | DB AI | ookubo0001 |
| 河野 彩名 | 画面設計・テスト | UI/UX AI ＋ QA AI | Banana1657 |


## 開発環境

## 3. セットアップ

- Node.js **24 LTS（v24.22.1）** / Voltaで固定
- Next.js + TypeScript
- PostgreSQL 17 + pgvector（Docker）
- 詳細：[docs/setup.md](docs/setup.md)
必要なもの：Python 3.9以上のみ（追加インストールなし）。

```
cd prototype/python
cp .env.example .env        # Windows: copy .env.example .env
# .env の AIVENGERS_API_KEY=APIキー入力  の「APIキー入力」を自分のAPIキーに書き換える
# 使うAIに合わせて PROVIDER / BASE_URL / MODEL も書き換える（例は .env.example に記載）
python server.py            # http://127.0.0.1:8000
```

## ブランチ運用
- `.env` は Git に入れません（`.gitignore` に `.env` / `aivengers.db` / `__pycache__/` / `.venv/` を登録済み）。
- 設定の名前は `AIVENGERS_PROVIDER` / `AIVENGERS_API_KEY` / `AIVENGERS_BASE_URL` / `AIVENGERS_MODEL`。
- Next.js側の `.env`（PostgreSQL用の設定など）とは別ファイルです。**混ぜないでください**。このフォルダの `.env` はAI接続の4項目だけです。

## 4. テスト

| ブランチ | 用途 | 直接push |
|---|---|---|
| `main` | 統合ブランチ。常に動く状態を保つ | ❌ 禁止 |
| 個人ブランチ | 各自の作業場所（`永田` `大久保` `kawano` `JO`） | ✅ 可 |


### 開発の流れ
| 種類 | 方法 | APIキー | 自動化 |
|---|---|---|---|
| 自動テスト | `python -m unittest discover -s tests` | 不要（モックAI） | する（CI: `.github/workflows/python-prototype.yml`） |
| 実API接続テスト（#1784） | `python test_connection.py "質問"` | 必要 | しない（手動） |

自動テストの範囲：`_normalize`（メッセージ整形）、エラー分類（キー未設定・401・429・5xx・タイムアウト・応答形式不正）、`init_db`（作成と重複なしの初期データ）、主要API（チャット、警告と無視、共有情報の引き継ぎ、成果物、ログCSV）、コードにAPIキーが直書きされていないこと。

1. `main` を最新にする（`git checkout main && git pull`）
2. 自分のブランチに切り替えて main を取り込む（`git merge origin/main`）
3. 作業してコミット
4. 個人ブランチを push する
5. `main` へ **Pull Request** を出す
6. **他の1人以上がレビュー**してからマージ
CIはNode側（`test: logger の単体テストとCI (#1827)`）とは別に、このフォルダ用のワークフローとして追加しています。

## 5. AI呼び出しの再試行（`ai_client.py`）

### PRのルール
- **自動で再試行するのはタイムアウトのみ**です（回数は `config.RETRY`、既定1回）。
- HTTP 429 / 5xx は**自動再試行せず**、すぐエラーを返します。
- エラーの `retryable: true` は「利用者が画面の再試行ボタンで再送してよい」という意味で、サーバが自動で再送する意味ではありません。

## 6. セキュリティ / スコープ

- マージ前に `npm run build` が通ることを確認する
- 関連するチケット番号を本文に書く（例：`#1771`）
- **PRは作った日にレビュー依頼を出す**（放置しない）
- 認証（#1813）は未確定のため、利用者・プロジェクトは固定（UID=1 / PID=1）です。**ローカル実験専用**で、**外部公開しないでください**。
- APIキーは `.env`（または環境変数）のみに置き、**コードへの直書きは禁止**です（自動テストで検出します）。
- PM AIのRedmine登録は未実装です。

## ファイル

## コミットメッセージ
| ファイル | 内容 |
|---|---|
| `server.py` | 試作サーバとAPI |
| `ai_client.py` | AI API呼び出し（OpenAI互換／Claude） |
| `config.py` | `.env` の読み込みと調整値 |
| `schema.sql` / `schema_postgres.sql` | SQLite版（使用）／PostgreSQL版（参考・未検証） |
| `static/index.html` | チャット画面 |
| `test_connection.py` | 実API接続テスト（手動） |
| `tests/test_core.py` | 自動テスト |
| `.env.example` | 設定の見本（**「APIキー入力」はここ**） |
