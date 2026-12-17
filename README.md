# AIvengers

PM / SE / UI-UX / DB / QA の 5 体と設計を検討する卒業研究用ワークスペースです。

通常画面を、プロジェクト一覧 → 開発室の 2 画面構成にしました。

- **`/`**: プロジェクト一覧（カード、進捗、担当 AI）
- **`/projects/[id]`**: 開発室（左にプロジェクト / 専門 AI タブ、中央に会話、右に進行状況と保存した内容）
- **`/notes`**: 設計メモ

紫を基調にした左ナビゲーション、プロジェクトカード、右ステータスパネルを追加しています。

現在の開発室（Phase 2a）は、次の 4 機能に絞っています。

1. **5 体チームレビュー**（PM / SE / UI-UX / DB / QA。PM は進行と統合を兼ねる）
2. **専門 AI との個別会話**（左タブで切り替え）
3. **RAG 引用**（通常の会話では RAG を使わない）
4. **設計メモ**（回答を保存・一覧）

プロジェクトタブと専門 AI タブを左に置き、**プロジェクト × 相談相手ごとに会話を分離**しています。会話は `ws_conversations.expert_key` で管理します（`team` / `pm` / `se` / `uiux` / `db` / `qa`）。

### プロジェクトの作成

- `/` の「新規プロジェクト作成」から名前と概要を入力
- プロジェクトと 5 工程を自動作成
- 最初の工程「背景整理」が active
- 作成後は開発室へ移動
- 資料はまだ 0 件なので、必要に応じて `/library` から追加

### アクセスパスコード

共有アプリは、パスコードを知っている人だけが開けます。

`.env.local`:

```env
APP_ACCESS_PASSWORD=共有するパスコード
AUTH_SECRET=32文字以上のランダム文字列
```

- 未設定の場合、全ページがログイン設定画面になる（fail closed）
- `/login` でパスコードを入力
- ログイン後は Cookie で 7 日間保持
- 右上のログアウトで解除
- パスコードを変更する場合は `AUTH_SECRET` も変更すると既存セッションを無効化できる
- パスコードはリポジトリにコミットしない

> これは GitHub アカウント本人かを判定する認証ではありません。GitHub でパスコードを共有した人だけが入れる、という運用です。

### 別 Wi-Fi・インターネットから共有する

Cloudflare Quick Tunnel を使うと、同じ Wi-Fi でなくても開けます。

```bash
# 初回のみ
brew install cloudflared

# アプリを起動
npm run build
npm run start:lan

# 別ターミナルでトンネルを起動
npm run tunnel
```

表示された `https://...trycloudflare.com` の URL を共有します。

- URL はトンネルを再起動するたびに変わります
- Mac がスリープすると停止します
- Quick Tunnel は uptime 保証なし。本番用は Named Tunnel かデプロイを使ってください
- URL を知っていても、パスコードがなければ入れません
- パスコードは GitHub の公開リポジトリに書かないでください

### AI 接続設定

- `/settings/ai` から、使用するAI（DeepSeek / Google Gemini / OpenAI）とモデルを選択
- AIごとにAPIキーを入力し、保存時に接続テストを実行
- キーはブラウザに保存せず、サーバー側で暗号化して `ws_app_settings` に保存
- 画面には末尾 4 文字だけを表示
- 設定画面で保存したAI・モデル・キーが `.env.local` より優先
- `.env.local` のキーは、画面で未設定のときのフォールバックとして使用
- 共有パスコードでログインしたユーザーなら、共有 URL からも変更可能
- `APP_ENCRYPTION_KEY` 未設定のローカル環境では `.data/ai-settings.key` を自動生成
- キーは `localStorage` に保存しない
- 使用できるモデルの候補を選ぶか、モデル名を直接入力できる

### プロジェクトの編集・削除

- 開発室右上の歯車、またはプロジェクトカードの歯車から `/projects/[id]/settings` を開く
- プロジェクト名・概要を編集
- プロジェクトを削除（確認ダイアログあり）
- 削除すると、そのプロジェクトの会話・資料・決定事項・成果物・工程も削除される

### 数字で決める選択肢

- 開発テーマの「決めること」が数字で決まる場合、2〜4個の選択肢を提案
- 例: 「合格の条件」に対して「3秒以内」「5秒以内」「10秒以内」
- AI の入力欄の上に選択肢ボタンを表示
- ボタンを押すと、選択した条件が入力欄に入る
- 「合格ライン」という言い方は使わず、具体的な数字と単位で表示

### AIの回答方針

- やさしい日本語で、短い文を使って回答
- 専門用語・カタカナ語・英単語はできるだけ避ける
- 必要な専門用語には短い説明を付ける
- 結論から書き、400〜800字を目安に簡潔にする
- 古い会話の難しい表現に引っ張られないよう、新しい回答はやさしく書き直す

### 5体チームから開発テーマを決める

5体チームの画面で回答が返ったあと、右パネルの「保存した内容」の下に「PM AIとの開発に進む」ボタンが表示されます。

- 5体チームの会話から、PM / SE / UI-UX / DB / QA の開発テーマを AI が1文ずつ整理
- テーマを DB に保存して、PM AI の画面へ遷移
- 各専門 AI の画面に、その AI の開発テーマを表示
- 開発テーマは AI のアイコン付きで上部に固定表示
- 数字で決める判断は、2〜4個の選択肢ボタンから選べる
- 各AIの画面で、そのAIが口語で「まずは決めること」「次は決めること」を話しかける
- その話しかけは AI アイコン付きで入力欄の上に常時表示
- 5体チームで再度ボタンを押すと、テーマを更新できる
- 現在の開発工程に合わせて、テーマ・提案・まずは/次は決めることを生成
- 「まずは」と「次は」の順番をそろえ、次は次の工程につながる内容にする
- 工程が変わると、そのAI画面を開いたときに自動で作り直す

### 保存した内容の役割

回答カードのボタンから、3種類に分けて保存できます。

- **設計メモ**: 回答をあとで読み返すためのメモ。「設計メモに保存」
- **決定事項**: 今後守るルール。AIの回答でも参照する。「決定にする」
- **タスク**: やることを分けた作業リスト。「タスクに分解」

右パネルでは、それぞれの件数と役割を表示します。

更新タイミング:

- ページを開いたとき
- 設計メモ保存・決定事項保存の直後（自動更新）
- 「更新」ボタンを押したとき
- タスク画面から戻ったとき / 再読み込みしたとき
- 別のPCで保存した場合は、そのPCで「更新」または再読み込み

### 最新の応答と次のAI

- AIの回答が返るたびに、その回答をもとに「まずは」「次は」「選択肢」を更新
- AIが「このAIでの決めることはまとまった」と判断すると、次のAIへ進むボタンを表示
- 進む順番: PM → SE → UI/UX → DB → QA → PM
- 会話中の回答が変わるたびに、ボタンの表示も変わる

### 会話の管理

- 「新しい会話」で、選択中の専門 AI の新しいスレッドを作成
- 「履歴」から過去の会話を選択
- 履歴から会話名を変更・削除
- 会話を切り替えると、その AI の会話だけを表示
- 最新の会話がデフォルト
- 会話を切り替えても、開いている会話を維持
- 「更新」で他の PC の変更を読み込み
- チーム実行の進行状況は折りたためる
- 5体チームの回答は「議論」をメインに表示
- 最後に「短い結論」と「5人チームで決めること」を表示

### 画面の改善

- 他のAIの会話を自動参照し、その旨を表示
- 直近の質問を入力欄の上に固定表示し、送信内容を見失わない
- ユーザー発言の背景色と文字色を調整
- 押せない検索・通知を非表示
- 本文と主要ラベルの文字サイズを拡大

左タブはスクロールに追従します。専門 AI ごとに複数の会話を持て、切り替え時は `updated_at` が最新の会話を表示します。会話参照も各専門 AI の最新会話を使います。

### チームの実行順

```text
PM（目的・スコープ・タスク）
  → SE（要件・設計）
  → UI/UX（画面・体験）
  → DB（データ・DB 設計）
  → QA（テスト・品質）
  → PM（統合・決定・次アクション）
```

専門 AI は 5 体ですが、PM が最初と最後の 2 回実行されるため、API 呼び出しは 6 回です。

### 他の専門 AI の会話を参照

各AIは、他の専門AIと5体チームの最新会話（各直近3メッセージ）を自動で参照します。**参考情報**として扱い、現在の会話と矛盾する場合は現在の会話を優先します。

- アクセスには共有パスコードが必要です。`/login` で入力します。
- 通常画面: `/`（プロジェクト一覧）、`/projects/[id]`（開発室）、`/notes`（設計メモ）
- 上級機能: `/library` 資料、`/artifacts` 成果物・決定・タスク、`/experiment` 実験、`/research` 研究ダッシュボード
- `/` の左ナビゲーションからプロジェクト一覧・AI 共同開発・成果物データベース・設計メモに移動できます。AI エージェント会議室とマイルストーンは「準備中」です。

上級機能は通常画面のナビゲーションには出していません。Phase 2a では使わなくて構いません。
- 研究用の質問本文・回答本文は、イベント payload と研究 CSV に保存しません。

## 1. 必要なもの

- Node.js **24.22.2**（Volta 推奨。`.nvmrc` は `24`）
- npm
- Docker Desktop（PostgreSQL 17 + pgvector）
- 空きポート: 3000（アプリ）、5433（DB）

## 2. セットアップ

### 同じ Wi-Fi 内の PC で動かす

サーバーを LAN に公開します。

```bash
npm run build
npm run start:lan
```

起動後に表示される Mac の IP を使って、共有先の PC で開きます。

```text
http://<MacのIP>:3000
```

例:

```text
http://10.23.130.55:3000
```

- `localhost:3000` は共有先の PC 自身を指すため使えません
- Mac と共有先が同じ Wi-Fi にいる必要があります
- Mac がスリープすると止まります
- Docker の DB も起動しておいてください
- macOS のファイアウォールで Node の受信を許可してください

> **注意**: パスコードを知っている人は、プロジェクトの閲覧・編集・削除ができます。パスコードは GitHub など信頼できる経路で共有し、第三者に転送しないでください。



```bash
git clone https://github.com/sn0525/AIvengers.git
cd AIvengers
npm install
cp .env.example .env
docker compose up -d
docker compose ps          # healthy を待つ
npm run db:migrate
npm run db:seed:workspace
npm run db:reindex:workspace
npm run dev
```

`db:reindex:workspace` は初回に埋め込みモデル（multilingual-e5-small）をダウンロードするため、数分かかることがあります。ネットワークが弱い場合は `EMBEDDING_PROVIDER=none` で語彙検索に退避できます（引用の質は下がります）。

### 環境変数

`.env`（DB 用。コミットしない）:

```dotenv
POSTGRES_USER=aivengers
POSTGRES_PASSWORD=aivengers_dev_pw
POSTGRES_DB=aivengers
DB_PORT=5433
DATABASE_URL=postgresql://aivengers:aivengers_dev_pw@localhost:5433/aivengers
```

`.env.local`（AI キー。コミットしない）:

```dotenv
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=your_api_key_here
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_TIMEOUT_MS=30000
DEEPSEEK_MAX_RETRIES=1
GEMINI_API_KEY=
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
GEMINI_MODEL=gemini-2.5-flash
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
EMBEDDING_PROVIDER=local
EMBEDDING_MODEL=Xenova/multilingual-e5-small
EMBEDDING_DIM=384
# 任意: 設定すると /research と研究 API が簡易パスコード保護になる
RESEARCH_PASSCODE=change-me
```

- 秘密は `.env.local` のみ。`NEXT_PUBLIC_` は付けない。
- キーが無い場合も画面は動き、AI 送信時だけエラーになります。
- `RESEARCH_PASSCODE` を設定した場合、`/research?passcode=...` で開きます。

## 3. 主なコマンド

| コマンド | 用途 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run check` | 型検査 + ESLint + Vitest |
| `npm test` | 単体テストのみ |
| `npm run build` | 本番ビルド |
| `npm run start` | 本番起動（実験本番はこちら） |
| `npm run db:migrate` | `db/migrations` を適用 |
| `npm run db:check` | DB 接続・テーブル確認 |
| `npm run db:seed:workspace` | プロジェクト・工程・資料・決定のシード |
| `npm run db:reindex:workspace` | 資料のチャンク・埋め込み再作成 |
| `npm run eval:rag` | RAG の hit@6 評価 |

健康確認:

```bash
curl -s http://localhost:3000/api/v1/health
curl -s http://localhost:3000/api/workspace/health
```

## 4. 実験の手順（被験者実験）

1. `npm run build && npm run start` で起動する（実験中は `next dev` を使わない）。
2. `pg_dump` でバックアップを取る。
3. `/research` を開き「被験者を追加」でコードを発行する。既存コードは 409 になる。
   現在は **P05 を正式被験者として実施済み**（P01〜P04 は予備／画面確認）。次の正式被験者は P06 以降になる。
4. 被験者にコードを渡し、`/experiment` でコード入力 → 同意 → 教示 → 4 課題（各 6 分）→ SUS を実施してもらう。
5. 各課題の質問は 10 回まで。時間切れは自動保存。リロードしても残り時間・質問回数・過去の回答はサーバーから復元される。
6. 終了後、`/research` で KPI・条件別比較・セッション一覧・ルーブリック（R1/R2）を確認する。
7. 「イベント CSV」「セッション要約 CSV」をダウンロードする。UTF-8 BOM / CRLF 付きで、本文は含まない。
8. 実験後は `pg_dump` と CSV を 2 か所に保存する。

条件はサーバーがセッションの `condition` から強制します（A=汎用単一 / B=専門単一 / C=専門単一+RAG / D=マルチ+RAG）。クライアントから mode や RAG を変えても上書きされます。

### データの削除・P01 の扱い

**現在の検証用 DB には P01〜P04（すべて予備・`is_pilot=true`）と P05（正式・実施済み）が残っています。** P01〜P04 は KPI・条件別集計・events CSV から自動で除外され、summary CSV では `excluded=yes` になります。

- P01: API 通しの予備。events 24 件（同意・SUS・終了イベントなし）
- P02: 画面確認の予備。4 セッションを完走したが質問・回答イベントなし、SUS 10.00
- P03: 画面確認の予備。4 セッション中 1 つが aborted、3 つが completed。質問 3 件、SUS 7.50
- P04: 画面確認の予備。4 セッション完了だが C のみ質問 0、SUS 5.00、イベント欠落
- P05: 正式 1 人目。4 セッション完了、各 1 質問・1 回答、SUS 5.00、引用 4 件。`instruction_viewed` / `sus_started` / `session_end` は旧プロセスのため欠落

P05 は正式データとして採用し、欠落イベントは制約として記録します。次の正式被験者は P06 です。P06 の実施前にサーバーを再起動し、イベントが揃うことを確認してください。

検証データを消してよい場合だけ、トランザクションで実行します（P01 も消えます）:

```sql
BEGIN;
DELETE FROM ws_conversations WHERE experiment_session_id IS NOT NULL;
DELETE FROM ws_participants;
COMMIT;
```

会話だけを消す場合（イベント・SUS・評価は残す）は `/experiment` の終了画面の「会話履歴を削除する」または
`POST /api/workspace/experiment/sessions/{id}/purge` を使います。DB 全体を消す `docker compose down -v` は通常使いません。

## 5. デモ用 3 分シナリオ

**準備（開始前）**: DB・アプリ起動、`/research` に P01 のデータ、資料 `order-system-spec.md` が準備完了であることを確認。ネットワーク切断に備えて、回答済み会話を 1 つ開いておく。

1. **0:00–0:30** `/` を開く。左の工程、中央の会話、右の根拠パネル、上部の「マルチ」「RAG」を見せる。
2. **0:30–1:20** 「注文確定の例外処理で、仕様の抜けは？」と送信。マルチ + RAG のまま、5 体の実行帯と統合回答を見せる。
3. **1:20–1:50** 回答内の引用 `[1]` を押す。右パネルの原文・カバレッジ・根拠なし表示を説明する。
4. **1:50–2:20** 「決定にする」→ 本文を確認して保存。右パネルの決定タブに `D-xx` が出ることを見せる。
5. **2:20–2:40** `/experiment` を開き、条件・残り時間・質問回数・イベント記録の方針を説明する（実験データは触らない）。
6. **2:40–3:00** `/research` を開き、KPI・条件別比較・SUS・CSV を見せる。「本文は保存せず、数値だけを記録している」と説明する。

## 6. アクセシビリティとキーボード操作

- 主要画面の先頭に「本文へスキップ」がある（Tab → Enter）。
- ダイアログ（保存・決定・確認）は開くと初期フォーカスが入り、Tab / Shift+Tab が内側で循環し、Esc で閉じ、閉じると元のボタンへ戻る。
- 右パネルと保存した内容の画面のタブは `←` `→` `↑` `↓` `Home` `End` で移動できる。
- 質問 → 引用チップ → 「決定にする」→ 保存 → 決定タブ、までキーボードのみで操作できる。
- 実行中はチャット領域と入力欄に `aria-busy`、状態は `aria-live` で通知する。
- モバイル 390px では左上・右上のパネルボタンで 3 ペインをドロワー表示する。

## 7. 既知の制約

- P01〜P04 は `is_pilot=true` の予備データです。KPI・条件別集計・events CSV から除外され、summary CSV には `excluded=yes` で残ります。P05 は正式データとして採用し、欠落イベントは制約として記録します。
- 実験画面には課題ごとの「質問のヒント」があります。全条件で同じ内容です。AI から質問してくるわけではないため、最初の一問の足がかりとして使います。
- タスク分解のチケットは `ws_tickets` に保存され、リロード後も復元されます（編集後は「保存」を押してください）。
- プロジェクト開始時の憲章固定（baseline）はまだ未実装です。通常の会話では RAG を使わず、新しい企画・別案を歓迎します。
- プロジェクトは `/` の「新規プロジェクト作成」から追加できます。作成時に 5 工程（背景整理・要件定義・設計レビュー・実装・検証・評価）が自動で作られます。
- 実験画面のリロード復元は残り時間・質問回数・会話 ID・過去の回答まで対応しています（DB のメッセージから復元）。
- 埋め込みは初回にモデルをダウンロードします。オフライン時は `EMBEDDING_PROVIDER=none` の語彙検索になります。
- 条件 C/D の引用は、回答に `[n]` が付いた場合だけ表示されます。引用が無い場合は「根拠なし」です。
- `RESEARCH_PASSCODE` は簡易ゲートです。本番で強固な認証が必要な場合はリバースプロキシ等で保護してください。
- 実験の 6 分タイマーはサーバーの `started_at` 基準ですが、クライアント時計の極端なずれは完全には補正できません。
- 添付ボタンは未実装（P5' の範囲外）です。

## 8. E2E・受入

- 手動 E2E の結果: [docs/e2e-checklist.md](docs/e2e-checklist.md)
- 受入の詳細: [docs/Aivengers_卒業研究設計書.md](docs/Aivengers_卒業研究設計書.md) §12.6
- スクリーンショット: [docs/screenshots/](docs/screenshots/)
  - `06-dashboard.png`: プロジェクト一覧
  - `07-project-workspace.png`: 開発室（新 5 体）
- 受入コマンド:

```bash
npm run check
npm run build
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/v1/health
```

## 9. トラブルシューティング

| 症状 | 対処 |
|---|---|
| DB に接続できない | `docker compose ps`、`.env` の `DATABASE_URL`、ポート 5433 |
| 埋め込みで落ちる | `npm run db:reindex:workspace`、`EMBEDDING_PROVIDER=none` |
| SSE が一括表示される | 本番ビルドで確認。プロキシのバッファリングを無効化 |
| 実験の残り時間がずれる | サーバーの `started_at` を確認。端末の時刻を自動同期 |
| 参加者コードが 409 | 既存コード。`/research` で次のコードを発行 |
| CSV が文字化け | UTF-8 BOM 付き。Excel でそのまま開く |
| `/research` がパスコード画面 | `.env.local` の `RESEARCH_PASSCODE` と `?passcode=` を確認 |

## 10. ライセンス・メンバー

卒業研究「でか☆つよ」の成果物です。メンバーと役割はリポジトリの履歴を参照してください。
