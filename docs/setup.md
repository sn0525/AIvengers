# 開発環境の構築手順

対象：AIvengers（でか☆つよ）
最終更新：2026-12-08
関連チケット：#1770（環境構築）、#1771（リポジトリ運用）、#1774（DB）

## 1. 必要なもの

- Git
- Node.js 24.22.2（Volta推奨）
- npm
- Docker Desktop（DBを使う場合）
- VS Code（推奨）

## 2. リポジトリをcloneする

```bash
git clone https://github.com/sn0525/AIvengers.git
cd AIvengers
```

## 3. Node.jsのバージョンを揃える

### Voltaを使う場合（推奨）

```bash
volta --version
node -v
```

`v24.22.2` になればOKです。`package.json` の `volta.node` により、リポジトリ内では自動的にこのバージョンが使われます。

Voltaが入っていない場合：

**macOS / Linux**

```bash
curl https://get.volta.sh | bash
exec $SHELL -l
```

**Windows (PowerShell)**

```powershell
winget install Volta.Volta
```

インストール後はPowerShellを開きなおしてから、`volta --version` で確認してください。

### nvmを使う場合

`.nvmrc` は `24` です。

```bash
nvm install 24
nvm use 24
node -v
```

> `.nvmrc` がUTF-16で保存されていた問題は #1770 で修正済みです（現在はUTF-8の `24`）。

## 4. 依存関係をインストールする

```bash
npm install
```

## 5. 開発サーバを起動する

```bash
npm run dev
```

ブラウザで http://localhost:3000 を開きます。Next.jsの初期画面が出ればOKです。

ビルド確認：

```bash
npm run build
```

## 6. DB（PostgreSQL 17 + pgvector）

> `docker-compose.yml` と `.env.example` は #1774 で main に統合済みです。

### 6.1 起動

```bash
cp .env.example .env
docker compose up -d
docker compose ps
```

`STATUS` が `Up (healthy)` になるまで待ちます。

### 6.2 拡張機能の確認

```bash
docker compose exec db psql -U aivengers -d aivengers -c "SELECT extname FROM pg_extension;"
```

`vector` が表示されればOKです（`plpgsql` も出ます）。

### 6.3 初期データの確認

```bash
docker compose exec db psql -U aivengers -d aivengers -c "SELECT * FROM vector_test;"
```

りんご / みかん / 車 の3行が出ればOKです。

### 6.4 接続先

```
postgresql://aivengers:aivengers_dev_pw@localhost:5433/aivengers
```

ホスト側のポートは **5433**（コンテナ内は5432）です。

### 6.5 データが残るか確認する（重要）

`vector_test` は初期化SQLが毎回3行入れるため、`count(*)` が3でも永続化の証明になりません。**4行目を入れてから** `down` → `up` してください。

```bash
docker compose exec db psql -U aivengers -d aivengers -c "INSERT INTO vector_test (content, embedding) VALUES ('PERSIST_CHECK', '[0.5, 0.5, 0.5]');"

docker compose down
docker compose up -d

docker compose exec db psql -U aivengers -d aivengers -tAc "SELECT count(*) FROM vector_test;"
```

`4` ならOKです。`3` なら `db_data` ボリュームが効いていません。

> `docker compose down` ではデータは消えません。`docker compose down -v` はデータを消すので、通常は使わないでください。

## 7. 環境確認表

#1770の完了条件です。各自が確認して記入してください。

| 名前 | OS | Docker | Node.js | エディタ | Git経験 |
|---|---|---|---|---|---|
| 永田 | macOS 26.5.1 (arm64) | 29.4.0 | v24.22.1 | VS Code 1.138.0 | あり（2.50.1） |
| 山口 | Windows 11 (x64) | 29.9.2 | v24.18.0 | VS Code 1.142.0 | あり（GitHub Desktop 3.6.10） |
| 大久保 | Windows 11 (x64) | 29.9.2 | v24.22.2 | VS Code 1.141.0 | あり（2.56.0） |
| 河野 | Windows11 (x64)  | 29.9.2 | v24.22.2 | VS Code 1.130.0 | あり (2.56.0)  |

> 永田の `node -v` はホームディレクトリでの計測値（v24.22.1）です。リポジトリ内でVoltaにより v24.22.2 に切り替わるか確認してください。

## 8. つまずいたとき

| 症状 | 対処 |
|---|---|
| `node -v` が 24.22.2 にならない | 場所を確認：macOS/Linuxは `which node`、WindowsのPowerShellは `Get-Command node`。Voltaなら macOS/Linux は `~/.volta/bin/node` になる。PATHを確認 |
| `npm run dev` でポート3000が使用中 | macOS/Linux：`lsof -ti:3000 \| xargs kill -9`。Windows：`netstat -ano \| findstr :3000` で最後の数字（PID）を調べ、`taskkill /PID <PID> /F`。または `npm run dev -- -p 3001` |
| `docker compose up -d` で `port is already allocated` | `.env` の `DB_PORT` を `5434` に変更 |
| `(healthy)` にならない | `docker compose logs db` を確認 |
| `vector` が出ない | `db/init/01_extensions.sql` があるか、マウント先を確認 |
| `down` → `up` で3行に戻る | `db_data` ボリュームの設定を確認。`down -v` を使っていないか確認 |
| Windowsでブランチ名が文字化け | `chcp 65001`、`git config --global core.quotepath false`、Git Bashを使う |
| `.env` がコミットされそう | `.gitignore` の `.env*` と `!.env.example` を確認 |

### Windowsの場合

```powershell
chcp 65001
git config --global core.quotepath false
```

`cp` の代わりに `Copy-Item .env.example .env`（PowerShell）または `copy .env.example .env`（cmd）を使ってください。

## 9. AI API（DeepSeek）

AI APIは **DeepSeek**（OpenAI互換）を使います。APIキーは取得済みです。

`.env.local` に以下を設定してください。

```dotenv
DEEPSEEK_API_KEY=取得したAPIキー
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_TIMEOUT_MS=30000
DEEPSEEK_MAX_RETRIES=1
```

- `.env.local` は `.gitignore` の `.env*` で除外されている。**コミットしない**
- APIキーは**サーバー側（Next.jsのAPIルート）のみ**で使う。`NEXT_PUBLIC_` を付けない
- `.env` に `.env.example` をコピーした場合、`DEEPSEEK_*` の行は削除してください。プレースホルダのままでは `configured: false` になります

#### Geminiで試す場合（暫定）

```dotenv
DEEPSEEK_API_KEY=GeminiのAPIキー
DEEPSEEK_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
DEEPSEEK_MODEL=gemini-2.5-flash
DEEPSEEK_TIMEOUT_MS=30000
DEEPSEEK_MAX_RETRIES=1
```

- 変数名はDeepSeekのままですが、OpenAI互換のためGeminiでも動きます
- `/health` の `provider` はベースURLから `gemini` と判定されます
- 評価実験ではDeepSeekに固定し、Geminiは開発確認用にしてください
- キーをチャット・PR・Wiki・スクリーンショットに貼らない
- キーがない場合、`/api/v1/health` は `ai.configured: false` を返し、AI送信時だけエラーになる（画面自体は動く）
- API仕様：[docs/design/api-design.md](design/api-design.md)
- 利用量はDeepSeekの残高に依存する。残高不足（402）は `AI_QUOTA_EXCEEDED` として扱う

### API基盤の確認

DBを起動・マイグレーションしてから、開発サーバを起動します。

```bash
npm run db:migrate -- --seed
npm run dev
```

```bash
curl http://localhost:3000/api/v1/health
curl http://localhost:3000/api/v1/projects
```

> Windows（PowerShell 5.1）では `curl` が別のコマンドの別名になります。`curl.exe http://localhost:3000/api/v1/health` のように `curl.exe` と入力してください。


- `health` が `status: ok`、`db: ok`、`ai.configured: true` なら基盤は動作しています
- `projects` にseedの「動作確認用プロジェクト」が返れば、DB接続とAPIが動作しています
- プロジェクト作成・工程更新のAPIも実装済みです
- API仕様：[docs/design/api-design.md](design/api-design.md)

## 10. 参考コマンド

```bash
# 状態確認
git status
npm run build

# DB
docker compose ps
docker compose logs -f db
docker compose exec db psql -U aivengers -d aivengers

# 停止（データは残る）
docker compose down

# 完全リセット（データは消える）
docker compose down -v
```
