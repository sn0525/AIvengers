# Cline 実装プロンプト集

対象: `docs/Aivengers_卒業研究設計書.md` を Cline（DeepSeek）に実装させるためのコピペ集。

> **重要 — 既存リポジトリでは P0/P1 を実行しない**
> 実際の `/Users/sn/sotsuken/GitHub/AIvengers` には、`docs/design/api-design.md`（`/api/v1`）、`pg`、migrations 0001〜0011、PM/SE/UI-UX/DB/QA の専門 AI、S1〜S8 の画面設計が既にある。
> このプロンプト集は**グリーンフィールド前提**なので、P0（create-next-app）と P1（001_init.sql）は既存資産と衝突する。既存リポジトリではこのプロンプト集の P0/P1 を使わず、`AIvengers_新設計_移行計画.md` の **P0'** から始めること。

## 使い方

1. リポジトリ直下に `docs/Aivengers_卒業研究設計書.md`、`docs/images/`、`.clinerules` を置く。
2. VSCode で Cline を開き、API Provider を **OpenAI Compatible**、Base URL を `https://api.deepseek.com/v1`、Model を `deepseek-flash` にする（設計書 §5.5）。
3. **P0 から順に**、各フェーズのプロンプトを貼る。1 フェーズ = 1 タスク。
4. 完了したら「完了確認」のコマンドを人間が実行し、差分を読んでから次へ進む。
5. 失敗したら「修正ループ」を使う。同じエラーを 3 回繰り返したら、いったん止めて人間が切り分ける。

> **注意**: 1 回のタスクで全部やらせると、コンテキスト圧縮で仕様を見失いやすい。どうしても一括なら「一括実行」を使うが、フェーズ分割を推奨する。

---

## P0: 足場・デザイントークン

### 目的

Next.js の骨格、依存、デザイントークン、3 ペインの静的 UI、`/api/health` のスタブを作る。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。リポジトリの
docs/Aivengers_卒業研究設計書.md の §0.4、§2.6、§4.3、§4.6、§5、§11.3 の P0 を読んでください。

# 前提
- Node.js 24.22.2 で作業する（違う場合は volta install node@24.22.2）。
- Tailwind の設定は既存を優先する。@tailwindcss/turbopack が無い場合は
  npm i -D @tailwindcss/turbopack を追加するか、@tailwindcss/postcss に切り替える。

# 最初に確認すること
- リポジトリの現状（package.json、src/app、compose.yaml、db/init、既存の logger.ts）を確認する。
- 既存ファイルがある場合は壊さない。空の場合は create-next-app で作る。
- 既存の Next.js のバージョン・Tailwind の設定を尊重する。

# 今回の範囲（P0 のみ）
1. Next.js 16.4.5 / React 19.3.0 / TypeScript strict / Tailwind v4 の骨格。
   空なら次を実行:
   npx create-next-app@16.4.5 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
2. 依存を追加:
   npm i postgres zod lucide-react react-markdown remark-gfm clsx tailwind-merge server-only @huggingface/transformers
   npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @playwright/test tsx
3. src/app/globals.css に §4.6 の @theme を定義する（色・書体・角丸・影・モーション）。
4. AppShell / TopBar / StatusBar の静的版。中央にダミーメッセージ 2 件。
   左レール（プロジェクト・工程・専門AI）、右パネル（根拠カード）も静的に。
5. src/app/api/health/route.ts は { app: "ok" } を返すだけ。
6. .env.example（§5.3）、.clinerules（付録 B）、package.json の scripts
   （dev/build/start/lint/typecheck/test/check/db:migrate/db:seed）を追加。
   db:migrate / db:seed の中身は P1 で実装するので、今は echo でよい。
7. next.config.ts に serverExternalPackages: ["@huggingface/transformers"] と
   Turbopack の Tailwind ローダーを設定する（§5.7）。

# 制約
- DB・AI・RAG・実験機能はまだ実装しない。
- 色の hex を直書きしない。§4.6 のトークンだけを使う。
- any を使わない。@ts-ignore を使わない。
- 日本語 UI。ライトテーマのみ。

# 完了条件
- npm run dev で 3 ペインが表示される。
- npm run typecheck と npm run build が成功する。
- 画面に生の hex 指定がない。

# 報告
変更ファイル、実行したコマンド、npm run build の結果、残課題を 5 行以内で報告してください。
```

### 完了確認

```bash
npm run typecheck
npm run build
npm run dev   # http://localhost:3000 を目視
```

---

## P1: DB・マイグレーション

### 目的

PostgreSQL 17 + pgvector のスキーマ、マイグレーション、シード、DB クライアント、`/api/health` と `/api/projects` を作る。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §5.2、§5.3、§5.4、§6、§7.4 の API-01/03、
§11.3 の P1 を読んでください。

# 今回の範囲（P1 のみ）
1. compose.yaml と db/init/01_extensions.sql を確認する（既存を尊重）。
   PostgreSQL 17 + pgvector、ホスト 5433、DB 名 aivengers。
2. db/migrations/001_init.sql を設計書 §6.3 の DDL のとおりに作る。
3. scripts/migrate.ts:
   - db/migrations/*.sql をファイル名順に適用
   - schema_migrations に記録
   - 1 ファイル 1 トランザクション
4. scripts/seed.ts:
   - Aivengers プロジェクト 1 件、工程 5 件（2 番目を active）
   - fixtures/order-system-spec.md（設計セットの fixtures からコピー）を documents に投入
   - チャンク化して chunks に保存（埋め込みは P5。今は embedding を null でよい）
   - 決定事項 D-01 / D-02
   - 冪等（再実行しても重複しない）
5. src/lib/db/client.ts:
   - postgres(DATABASE_URL, { max: 10, idle_timeout: 20 })
   - import 'server-only'
6. src/lib/db/queries.ts と types.ts:
   - プロジェクト・工程・資料の取得
7. /api/health を実装:
   - db: select 1、latencyMs、migration
   - deepseek: configured、model
   - embedding: provider、model、loaded=false
8. /api/projects の GET / PATCH（工程の status 更新を含む。
   active は 1 つだけ。トランザクションで切り替える）。

# 制約
- 設計書 §6.3 の列名・型・制約を変えない。
- SQL はパラメータ化。文字列連結禁止。
- 秘密をログに出さない。
- 既存の db/init を削除しない。

# 完了条件
- docker compose ps が Up (healthy)
- npm run db:migrate が成功し、再実行しても壊れない
- npm run db:seed が成功し、再実行しても重複しない
- psql で projects 1 / steps 5 / documents 1 / chunks 5 以上
- curl http://localhost:3000/api/health で db.ok が true

# 報告
テーブル数、シード件数、health の出力、残課題を報告してください。
```

### 完了確認

```bash
docker compose ps
npm run db:migrate
npm run db:seed
docker compose exec db psql -U aivengers -d aivengers -c "select count(*) from chunks;"
curl -s http://localhost:3000/api/health | jq
```

---

## P2: UI シェル（静的）

### 目的

モックに近い 3 ペイン UI、状態表示、レスポンシブ、キーボード、a11y を作る。API にはまだ繋がない。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §4（4.1〜4.11）と §11.3 の P2 を読んでください。
画像は docs/images/ui-workspace.png にあるが、Cline からは見えないので、
§4.3 の寸法と §4.4 の要素表、§4.6 のトークンに従ってください。

# 今回の範囲（P2 のみ）
1. ui/ のプリミティブ:
   Button, IconButton, Chip, Badge, Tabs, Dialog（ネイティブ dialog）,
   Toast, Switch, EmptyState, Skeleton, Tooltip。
2. shell:
   AppShell, TopBar, StatusBar。左 272px / 中央 / 右 356px / 上 64px / 下 30px。
   スクロールするのは中央だけ。
3. 左レール:
   ProjectCard, StepRail, ExpertList, マルチエージェントのスイッチ, RecentDocs。
4. 中央:
   ChatHeader, ConditionBanner, MessageList, UserMessage, AnswerCard,
   AgentRunStrip, ReasoningPanel, Composer, CitationChip。
5. 右パネル:
   ContextPanel（タブ: 根拠 / 成果物 / 決定）, SourceCard, CoverageCard, DecisionList。
6. 静的データで、通常・空・ストリーミング・根拠なし・エラーの 5 状態を
   開発用のクエリ（?state=empty など）で切り替えられるようにする。
7. レスポンシブ（§4.9）: 1200/1024/768 で右パネルをドロワー、左をアイコンレールに。
8. キーボード（§4.8）: ⌘↵ 送信、Esc で閉じる、フォーカスリング。
9. a11y: アイコンボタンに aria-label、role="log"、aria-live、色だけに頼らない。

# 制約
- API・DB・AI は呼ばない。静的データのみ。
- 外部 UI ライブラリを追加しない。アイコンは lucide-react。
- 色は §4.6 のトークンのみ。
- アニメーションは CSS の transition。framer-motion を追加しない。
- 実験画面（S-04）とダッシュボード（S-05）は P7 なので、今は作らない。

# 完了条件
- 1600 / 1280 / 1024px でレイアウトが崩れない。
- キーボードだけで全ボタンに到達できる。
- axe で critical が 0。
- ?state=empty / streaming / error / no-citation が表示できる。
- npm run build が成功する。

# 報告
作成したコンポーネント、状態の切り替え方、確認した画面幅、残課題を報告してください。
```

### 完了確認

```bash
npm run build
npm run dev
# 1600 / 1280 / 1024 で目視。Tab キーで巡回。
```

---

## P3: 対話（単一 AI）

### 目的

DeepSeek とのストリーミング対話、保存、停止、再試行、履歴を実装する。まだマルチ・RAG は入れない。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §7（7.1〜7.6）、§8.1、§8.3.1、§8.8、
§11.3 の P3 を読んでください。

# 今回の範囲（P3 のみ）
1. src/lib/ai/deepseek.ts:
   - fetch で https://api.deepseek.com/chat/completions を呼ぶ
   - model は env.DEEPSEEK_MODEL（既定 deepseek-flash）
   - stream: true, stream_options.include_usage
   - thinking: { type: "enabled" }, reasoning_effort: "high"
   - SSE をパースし、content / reasoning_content / usage を返す
   - 401 / 402 / 429 / 5xx / timeout を §7.2 / §8.8 のコードに変換
2. src/lib/validation/chat.ts: zod スキーマ。
3. src/app/api/chat/route.ts:
   - 単一モード（mode="single"）だけ実装
   - conversation が無ければ作成、user メッセージを保存
   - runs を running で作成
   - SSE で run / delta / done / error を返す
   - 完了時に assistant メッセージと runs の集計を保存
   - 停止時は部分内容を保存し status="aborted"
4. src/hooks/useChatStream.ts:
   - POST → ReadableStream を読む → 状態更新
   - AbortController で停止
5. UI 接続:
   - Composer から送信、MessageList に表示
   - ストリーミング中のカーソル、停止ボタン、再試行
   - 保存状態をステータスバーに表示
6. 会話履歴 API（GET/POST/DELETE /api/conversations）と、履歴を開く UI。
7. API キー未設定・402・429 の表示（§4.7 のマイクロコピー）。

# 制約
- マルチエージェント・RAG・資料はまだ実装しない。
- API キーをクライアントに出さない。NEXT_PUBLIC_ を使わない。
- 質問本文をログに出さない。
- SSE のヘッダは §7.5（no-cache, no-transform, X-Accel-Buffering: no）。

# 完了条件
- 質問すると 1.5 秒以内に最初のトークンが表示される。
- リロードしても履歴が残る。
- 停止すると 2 秒以内に止まり、部分回答が残る。
- API キー空 / 402 / 429 で指定のエラーが出る。
- runs に tokens_in / tokens_out / latency_ms が入る。
- npm run build が成功する。

# 報告
動作確認した質問、SSE のイベント順、DB の runs 行、残課題を報告してください。
```

### 完了確認

```bash
npm run dev
# 画面から質問 → 停止 → 再読み込み
docker compose exec db psql -U aivengers -d aivengers -c \
  "select status, tokens_in, tokens_out, latency_ms from runs order by created_at desc limit 3;"
```

---

## P4: 専門 AI・マルチエージェント

### 目的

5 体のペルソナ、順次実行、エージェント実行帯、統合、失敗時の継続、コスト記録を実装する。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §8.2、§8.3（8.3.1〜8.3.6）、§8.6、§8.8、
§11.3 の P4 を読んでください。

# 今回の範囲（P4 のみ）
1. src/lib/ai/prompts.ts:
   - 共通システムプロンプト（§8.3.1）
   - planner / architect / engineer / critic / integrator（§8.3.2〜8.3.6）
   - テンプレート変数（projectName, stepName, decisions, sources, task）を埋める関数
2. src/lib/ai/orchestrator.ts:
   - 実行順: planner → architect → engineer → critic → integrator
   - 前段の出力を最大 1,200 字で次に渡す
   - 各段の max_tokens は 2,048、統合は 4,096
   - 失敗した段は skipped にし、統合に「失敗した」と伝えて続行
   - AbortController で中断
3. /api/chat に mode="multi" を追加:
   - run_steps を各段の開始・完了で更新
   - SSE: agent(start) → reasoning/delta → agent_end → … → citations → done
   - 統合の delta は expertId="integrator"
4. AgentRunStrip:
   - 5 体の状態（待機 / 実行中 / 完了 / 失敗 / スキップ）、所要時間、合計
   - 実行中はドットを脈動（prefers-reduced-motion で停止）
5. コスト計算（src/lib/ai/cost.ts）とステータスバー表示。
6. 実験条件 D のフラグをサーバーで強制する（§9.1）。クライアントの指定を信用しない。

# 制約
- RAG はまだ入れない（P5）。
- エージェントを並列実行しない（順次）。
- 1 回の回答で 5 回を超えて API を呼ばない。
- 失敗時に無限リトライしない（1 回まで）。

# 完了条件
- マルチ ON で 5 体が順に表示され、統合回答が出る。
- 1 体を強制的に失敗させても統合回答が返る。
- 停止で 2 秒以内に止まる。
- runs.cost_usd と run_steps が保存される。
- npm run build が成功する。

# 報告
5 体の所要時間、合計トークン、コスト、失敗時の挙動、残課題を報告してください。
```

### 完了確認

```bash
# マルチで質問後
docker compose exec db psql -U aivengers -d aivengers -c \
  "select ordinal, expert_id, status, tokens_out, latency_ms from run_steps order by created_at desc, ordinal limit 5;"
```

---

## P5: RAG・引用

### 目的

資料の取り込み、チャンク化、埋め込み、ハイブリッド検索、引用 UI、カバレッジを実装する。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §3.2 の F-02/F-04、§7.4 の API-04/05、
§8.5、§11.3 の P5 を読んでください。

# 今回の範囲（P5 のみ）
1. src/lib/ai/rag.ts:
   - chunkDocument（§8.5.1。400〜700字、80字オーバーラップ、見出し保持）
   - embed（§8.5.2。multilingual-e5-small、384次元、query/passage の接頭辞）
   - hybridSearch（§8.5.3 の SQL。RRF k=60、上位6件、同一資料は最大2件）
   - buildSources / parseCitations / coverage（§8.5.4〜8.5.5）
2. next.config.ts に serverExternalPackages: ["@huggingface/transformers"]。
3. /api/documents:
   - POST（title, kind, content。2MB・空文字を検証）
   - 同期でチャンク化・埋め込み・保存
   - 埋め込み失敗時は status="ready" のまま語彙検索のみ
   - GET 一覧、DELETE、POST reindex
4. /api/chat に RAG を追加:
   - useRag=true なら検索し、<sources> を組み立てる
   - mode="rag"（条件 C）を実装
   - 回答後に citations を保存し、SSE の citations イベントで送る
5. UI:
   - Composer の「根拠を必須」スイッチ
   - 回答の引用チップ、右パネルの SourceCard、CoverageCard
   - チップクリックで該当カードをハイライト
   - 引用0件の「根拠なし」バッジ
6. src/app/library/page.tsx（S-02）: 一覧、追加ダイアログ、削除、再インデックス。
7. scripts/eval-rag.ts と fixtures/eval-rag.json（設計セットの 12 問をコピー）。hit@6 を表示。

# 制約
- 埋め込みはローカル。外部の埋め込み API を追加しない。
- 資料本文をログに出さない。
- 引用番号は 1 始まりで、<sources> の番号と一致させる。
- 範囲外の引用番号は捨てる。
- PDF / DOCX は対象外（md / txt / paste のみ）。

# 完了条件
- md を取り込むと chunks ができ、質問に引用が付く。
- 引用チップ → 右パネルがハイライト。
- 資料0件で「根拠なし」バッジ。
- 埋め込み失敗時も語彙検索で回答できる。
- npm run test（chunker / RRF / citations / coverage）が成功。
- scripts/eval-rag.ts の hit@6 が 0.8 以上。

# 報告
取り込んだ資料、チャンク数、hit@6、引用の確認結果、残課題を報告してください。
```

### 完了確認

```bash
npm run dev
# 資料を追加 → 質問 → 引用を開く
npx tsx scripts/eval-rag.ts
npm run test
```

---

## P6: 成果物・決定事項・タスク

### 目的

対話の結果を資産として保存・編集し、タスク案を JSON で生成する。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §3.2 の F-06/F-07/F-08、§7.4、§8.3.8、
§11.3 の P6 を読んでください。

# 今回の範囲（P6 のみ）
1. /api/artifacts の GET/POST/PATCH/DELETE。
2. /api/decisions の GET/POST/PATCH。code は D-01 から連番（重複しない）。
3. AnswerCard の「成果物に保存」「決定事項に追加」。
4. /artifacts ページ（S-03）:
   - タブ: 成果物 / 決定事項 / タスク
   - 一覧、詳細、編集、削除、空状態
5. /api/tasks/breakdown:
   - 元メッセージから §8.3.8 のプロンプトで JSON を生成
   - zod で検証、失敗時は 1 回だけ再生成
   - それでも失敗したら 422 とエラー
6. タスク表の編集、Markdown / CSV エクスポート。

# 制約
- Redmine へは送信しない（JSON / Markdown まで）。
- 成果物の本文をログに出さない。
- 削除は確認ダイアログを挟む。
- 決定事項の code はトランザクションで採番する。

# 完了条件
- 保存・編集・削除がリロード後も残る。
- 決定コードが D-01 から連番。
- タスク JSON がスキーマを通り、Markdown に変換できる。
- 空状態が表示される。
- npm run build が成功する。

# 報告
作成した画面、API、確認した CRUD、残課題を報告してください。
```

---

## P7: 実験・ダッシュボード

### 目的

条件割当、実験参加フロー、イベント収集、SUS、研究ダッシュボード、CSV を実装する。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §7.4 の API-12/13/14、§9（9.1〜9.8）、
§4.4 の S-04/S-05、§11.3 の P7 を読んでください。

# 今回の範囲（P7 のみ）
1. 条件割当（§9.3）:
   - src/lib/experiment/conditions.ts に CONDITION_ROWS / TASK_ROWS / assignSessions
   - 単体テストで、order 0〜3 の条件・課題が重複しないことを確認
2. /api/experiment/participants:
   - POST で P01 から採番、order_index = count % 4、4 セッション作成（position 1〜4）
   - GET /[code] で参加者・セッション・次に実施する課題・SUS の有無
3. /experiment（S-04）:
   - コード入力 → 同意 → 教示 → 課題 → SUS → 終了（セッションは position 昇順）
   - 課題文は fixtures/experiment-tasks.md の T1〜T4。ゴールドは UI に出さない。
   - タイマーはサーバーの started_at から計算（クライアント時計を信用しない）
   - 質問回数 10 回、1 課題 6 分、時間切れで自動保存
   - リロード復元（sessionStorage + サーバー）
   - 中断確認
4. イベント:
   - src/lib/experiment/client.ts にキュー（localStorage、最大500件）
   - /api/experiment/events に最大50件を送信、event_uid で冪等
   - 30秒後とオンライン復帰時にフラッシュ
   - payload は §9.4 の許可キーのみ（zod で強制）
5. SUS フォームと /api/experiment/sus。採点は §9.5 の式。単体テスト。
6. /api/experiment/sessions/[id]/purge（会話削除）。
7. /research（S-05）:
   - KPI 4枚、条件別比較、工程別滞在時間、セッション一覧
   - ルーブリック入力（4観点、R1/R2）
   - CSV エクスポート（events / summary、BOM、CRLF）
8. 実験中は条件・機能フラグを UI から変更できないようにする。

# 制約
- 質問本文・回答本文をイベント payload / CSV に入れない。
- 条件はサーバーで強制する。クライアントの値を信用しない。
- 外れ値（600秒超）は excluded フラグで残す（行を消さない）。
- グラフは CSS/SVG。チャートライブラリを追加しない。

# 完了条件
- 参加者 P01 で 4 条件を通しで実施できる。
- リロードで残り時間・質問回数が復元される。
- イベントが DB に入り、CSV と件数が一致する。
- 通信断 → 復帰でイベントが送られる。
- ダッシュボードの数値が CSV と一致する。
- SUS の計算が単体テストで通る。
- npm run build が成功する。

# 報告
P01 の通し結果、イベント件数、CSV の列、SUS の値、残課題を報告してください。
```

### 完了確認

```bash
npm run db:seed
npm run dev
# P01 で通し実施
docker compose exec db psql -U aivengers -d aivengers -c \
  "select condition, task_no, status from experiment_sessions where participant_id = (select id from participants where code='P01') order by task_no;"
curl -s "http://localhost:3000/api/research/export?type=summary" | head -3
```

---

## P8: 仕上げ・E2E

### 目的

空状態・エラー・a11y・性能・E2E・README・デモを仕上げる。

### 貼るプロンプト

```text
あなたは Aivengers の実装者です。設計書 §4.7、§4.9、§4.10、§10、§12、§13.3、
§11.3 の P8 を読んでください。

# 今回の範囲（P8 のみ）
1. 空状態・ローディング・エラー・オフラインの最終確認（§4.7 の文言）。
2. a11y: axe で critical/serious 0、キーボード巡回、コントラスト、reduced motion。
3. 性能: 初期 JS、LCP、DB の EXPLAIN、不要な再レンダリング。
4. Playwright E2E を 3 本:
   - 質問 → 回答 → 引用
   - 資料取り込み → 引用
   - 実験 1 条件 → SUS → ダッシュボード
5. README.md:
   - セットアップ（macOS / Windows）
   - 環境変数
   - 実験の実施手順
   - トラブルシュート（§13.2）
6. デモ脚本（§13.3）と、ネットワークなしでも見せるためのサンプル会話。
7. `npm run check` と `npm run build` を通す。

# 制約
- 新機能を追加しない。バグ修正と品質向上だけ。
- 設計書と実装が違う場合は、実装を直すか、設計書に「実装上の変更」を追記する。
- テストの期待値を書き換えて通さない。

# 完了条件
- npm run check / npm run build / npm run test:e2e が成功。
- 5 分のデモが止まらずに通る。
- README の手順で、別の PC が環境構築できる。
- 実験前チェックリスト（§12.7）が全部チェックできる。

# 報告
E2E の結果、a11y の結果、デモの通し、残課題を報告してください。
```

---

## 一括実行（非推奨・どうしても 1 回で投げる場合）

```text
あなたは Aivengers の実装リーダーです。リポジトリの
docs/Aivengers_卒業研究設計書.md を読み、§11.3 の P0 から P8 までを
この順番で実装してください。

# 進め方
- 各フェーズの冒頭で、設計書の該当節を読み、変更するファイルを列挙する。
- 実装後、npm run check と npm run build を実行する。
- 成功したら git add -A && git commit -m "feat: Pn ..." でコミットする。
  ただし .env は絶対にコミットしない。
- 失敗したら修正して再実行する。3 回失敗したら、そのフェーズで止まり、
  エラー全文・試したこと・詰まっている点を報告する。
- 仕様が曖昧なら §0.4 の既定値に従う。技術スタックを勝手に変えない。
- 質問本文・回答本文をログや CSV に出さない。
- 各フェーズの完了時に、変更ファイル・実行コマンド・残課題を 5 行以内で報告する。

# 禁止
- any / @ts-ignore（理由コメントなし）
- NEXT_PUBLIC_ に秘密を置くこと
- db/migrations/ の適用済みファイルの編集
- git push / docker compose down -v / rm -rf
- 設計書にない大幅な機能追加

まず P0 から始めてください。コンテキストが圧縮されたら、
「§11.3 の現在のフェーズを再確認して続行」と指示してください。
```

---

## 修正ループ

```text
以下のエラーを修正してください。設計書の §{{section}} に従ってください。

# 症状
{{error}}

# 期待する動作
{{expected}}

# 再現手順
{{steps}}

# 制約
- 変更するファイルは {{files}} だけにする。
- 既存の API・DB スキーマを変えない。
- 修正後に npm run check を実行し、結果を報告する。
- 原因が設計書の矛盾なら、実装を変えずに「設計書 §x の矛盾」と報告する。
```

---

## レビュー依頼（実装後の確認）

```text
あなたはレビュアーです。設計書 §3.1 の機能一覧と §12.6 の受入表に対して、
現在の実装の不足をレビューしてください。コードは変更しないでください。

# 出力
1. 未実装の必須機能（F-xx）
2. 受入基準を満たしていない項目（AC-xxx）
3. セキュリティ・プライバシーの懸念
4. 実験の統制に関する懸念
5. 優先して直すべき 5 件

# 制約
- 推測で「たぶん動く」と書かない。ファイルと行を示す。
- 設計書にない機能を「不足」と数えない。
```
