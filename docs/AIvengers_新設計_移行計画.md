# AIvengers 新設計 移行計画（既存リポジトリ適用版）

**決定**: 2026-12-03、3 ペイン UI・新 API・新 DB に寄せる（新設計）。
**ただし、既存の `/api/v1`・既存テーブル・既存テストは削除しない。** 新設計を `ws_` 接頭辞で並行追加し、失敗したら `main` に戻せるようにする。

対象: `/Users/sn/sotsuken/GitHub/AIvengers`（`sn0525/AIvengers`）
ブランチ: `feat/workspace-v2`（作成済み）

---

## 1. 現状（2026-12-03 12:13 時点）

| 項目 | 状態 |
|---|---|
| Git | `main` / clean / 最新 `9f0c837`（PR #20） |
| Node | v24.22.2（Volta 指定と一致） |
| DB | `aivengers-db` が `Up (healthy)`、port 5433 |
| テスト | 26 件すべて成功 |
| ビルド | 成功。`/api/v1/health`・`/api/v1/projects`・`/api/v1/projects/[id]/phases` が動作 |
| UI | `/` は create-next-app の初期画面。`/experiment` はログ機能の手動テストページ |
| 既存設計 | `docs/design/api-design.md`（`/api/v1`、PM/SE/UI-UX/DB/QA、S1〜S8） |
| 未実装 | チャット・メッセージ・成果物・共有コンテキスト |

---

## 2. 共存ルール（既存を壊さない）

| 領域 | 既存 | 新設計 | 備考 |
|---|---|---|---|
| 画面 | `/`（初期画面）、`/experiment`（テスト） | `/` を 3 ペインに置換。`/experiment` は P7 で新実験画面に置換 | 旧テストは P7 で `/experiment/legacy` に退避 |
| API | `/api/v1/*` | `/api/workspace/*` | 旧 API は残す。新 UI は新 API のみ使う |
| DB | `users` / `specialists` / `chats` / `messages` / `artifacts` / `event_logs` / `projects` / `project_phases` / `shared_context` | `ws_*` 接頭辞の新テーブル | 既存テーブルは変更しない |
| 専門 AI | `specialists` テーブル（PM/SE/UI-UX/DB/QA） | `src/lib/workspace/agents.ts` の静的 5 体（企画/設計/実装/検証/統合） | 新 UI は静的定義を使う。DB の specialists は旧 API 用に残す |
| DB 接続 | `src/lib/db.ts`（`pg`） | そのまま再利用 | `postgres` パッケージは追加しない |
| DeepSeek | `src/lib/ai/deepseek.ts`（stream 対応済み） | 拡張して再利用 | `reasoning_content` / `thinking` / usage を追加 |
| ログ | `src/lib/logger.ts`（localStorage） | 新実験は `src/lib/workspace/experiment-client.ts` | 旧 logger は残す |
| 環境変数 | `.env`（DB）と `.env.local`（AI）の分離 | 維持 | 新変数もこの分離に従う |
| Next 設定 | `cacheComponents: true` | 維持 | 新ページはクライアント fetch か `force-dynamic` で対応 |
| 名称 | `AIvengers` | 画面表記も **AIvengers** に統一 | 設計書の「Aivengers」は文書名としてのみ |

---

## 3. 新テーブル（`db/migrations/0012_workspace_core.sql`）

既存の `schema_migrations` に `0012_...` として追加する。`001_init.sql` は作らない。

| 新テーブル | 用途 | 主な列 |
|---|---|---|
| `ws_projects` | プロジェクト | id, name, description |
| `ws_steps` | 工程 | project_id, ordinal, name, status |
| `ws_documents` | 資料 | project_id, title, kind, content, status |
| `ws_chunks` | 検索単位 | document_id, heading, content, embedding vector(384) |
| `ws_conversations` | 会話 | project_id, title, condition, experiment_session_id |
| `ws_messages` | 発言 | conversation_id, role, expert_id, content, reasoning, tokens |
| `ws_runs` | 実行 | conversation_id, mode, condition, model, status, cost |
| `ws_run_steps` | エージェント単位 | run_id, expert_id, ordinal, status, content |
| `ws_citations` | 引用 | message_id, chunk_id, marker, quote |
| `ws_artifacts` | 成果物 | project_id, title, kind, content |
| `ws_decisions` | 決定事項 | project_id, code, body, status |
| `ws_participants` | 被験者 | code, order_index |
| `ws_experiment_sessions` | 条件×課題 | participant_id, condition, task_no, position, status |
| `ws_experiment_events` | 操作ログ | event_uid, session_id, type, payload, occurred_at |
| `ws_sus_responses` | SUS | participant_id, answers, score |
| `ws_evaluations` | ルーブリック | participant_id, condition, rater, 4 観点 |

**注意**
- `vector(384)` を使うため、`create extension if not exists vector;` を先頭に置く（既存で有効）。
- `alter database` は使わない（マイグレーションはトランザクション内で実行されるため）。
- `ws_` の外部キーは `ws_` 内で完結させる。既存テーブルとは結合しない。
- 既存 `projects` と名前が似るので、SQL では必ず `ws_` を付ける。

---

## 4. 新 API（`/api/workspace/*`）

| メソッド | パス | 用途 |
|---|---|---|
| GET | `/api/workspace/health` | DB・DeepSeek 設定の確認 |
| POST | `/api/workspace/chat` | SSE で回答生成 |
| GET/POST | `/api/workspace/documents` | 資料一覧・取り込み |
| DELETE | `/api/workspace/documents/[id]` | 資料削除 |
| GET/POST | `/api/workspace/conversations` | 会話一覧・作成 |
| GET | `/api/workspace/conversations/[id]` | 会話復元 |
| GET/POST | `/api/workspace/artifacts` | 成果物 |
| GET/POST | `/api/workspace/decisions` | 決定事項 |
| POST | `/api/workspace/experiment/participants` | 被験者作成 |
| GET | `/api/workspace/experiment/participants/[code]` | 次セッション取得 |
| POST | `/api/workspace/experiment/events` | イベント送信 |
| POST | `/api/workspace/experiment/sus` | SUS |
| GET | `/api/workspace/research/overview` | 集計 |
| GET | `/api/workspace/research/export` | CSV |

旧 `/api/v1/*` はそのまま。新 UI からは呼ばない。

---

## 5. フェーズ（P0'〜P8'）

| フェーズ | 内容 | 目安 | 完了条件 |
|---|---|---|---|
| P0' | ブランチ・依存・トークン・3 ペイン静的 UI・health | 0.5 日 | `/` が 3 ペイン。`/api/workspace/health` が返る。build/test/lint 成功 |
| P1' | `0012_workspace_core.sql`・`ws` リポジトリ・シード | 0.5 日 | `npm run db:migrate` で `ws_*` 作成。既存テーブル無傷 |
| P2' | UI 状態（空/実行中/失敗/根拠なし）・レスポンシブ・a11y | 1 日 | 5 状態を切替確認。1024/1280/1600 で崩れない |
| P3' | 単一 AI チャット（SSE・保存・停止） | 1 日 | 1.5 秒以内に最初のトークン。`ws_messages` / `ws_runs` 保存 |
| P4' | 5 体の専門 AI・マルチエージェント | 1 日 | 5 体が順に表示。1 体失敗でも統合 |
| P5' | RAG（取り込み・埋め込み・引用） | 1.5 日 | 引用チップ→原文。hit@6 0.8 以上 |
| P6' | 成果物・決定事項・タスク | 1 日 | CRUD・JSON 出力 |
| P7' | 実験・ダッシュボード | 1.5 日 | P01 で 4 条件通し。CSV 一致 |
| P8' | 仕上げ・E2E | 1 日 | check/build/E2E/デモ |

**各フェーズの完了時に `npm run lint && npm test && npm run build` を実行する。** 既存 26 テストを壊さない。

---

## 6. P0' のプロンプト（Cline に貼る）

```text
あなたは AIvengers の実装者です。既存リポジトリを壊さず、新しい 3 ペイン UI の足場を作ってください。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md（このファイル）
- docs/Aivengers_卒業研究設計書.md の §4（UI）、§5.2（ディレクトリ）、§5.6（スクリプト）
- 既存の src/app/layout.tsx、src/app/globals.css、src/lib/db.ts、src/lib/ai/deepseek.ts
- docs/design/api-design.md の §9.4（既存実装の範囲）

# 前提
- ブランチ: feat/workspace-v2（すでに作成済み。切り替え済みか確認する）
- 既存の /api/v1、db/migrations/0001〜0011、既存テスト、docs/design は変更しない。
- 既存の src/lib/db.ts、src/lib/ai/deepseek.ts、src/lib/logger.ts は残す。
- .env / .env.local は編集しない。.env.example に追記するだけ。
- 画面表記は「AIvengers」に統一する。
- Node 24.22.2 / Next 16.4.5 / Tailwind 4 / pg を使う。postgres パッケージは追加しない。

# 今回の範囲（P0' のみ）
1. 依存を追加:
   npm i zod lucide-react react-markdown remark-gfm clsx tailwind-merge server-only
2. src/app/globals.css を §4.6 のデザイントークンに置き換える。
   - @import "tailwindcss"; は残す。
   - body は paper 背景・ink 文字・日本語フォント。
3. src/app/layout.tsx:
   - Geist の Google Fonts を外し、system の日本語フォントにする。
   - lang="ja"、metadata を AIvengers に変更。
   - LayoutProps<"/"> の型は残す。
4. src/lib/workspace/agents.ts:
   - 5 体（planner / architect / engineer / critic / integrator）の id・name・short・color・systemPrompt の雛形。
   - まだ API は呼ばない。
5. src/lib/workspace/mock.ts:
   - プロジェクト 1 件、工程 5 件、会話 1 件、回答 1 件のサンプル。
6. src/components/workspace/:
   - WorkspaceShell / TopBar / LeftRail / ChatPanel / ContextPanel / StatusBar。
   - 3 ペイン: 左 272px、中央可変（最小 600px）、右 356px、上 64px、下 30px。
   - 色は §4.6 のトークンのみ。hex を直書きしない。
   - 静的データでよい。API・DB はまだ呼ばない。
7. src/app/page.tsx を WorkspaceShell に置き換える（create-next-app の初期画面を消す）。
8. src/app/api/workspace/health/route.ts:
   - { app: "ok", db: { ok, latencyMs }, ai: { configured, model } } を返す。
   - 既存の query() と isDeepSeekConfigured() を再利用する。
   - DB が落ちていても 200 で返す（画面を壊さない）。
9. .env.example に次を追記（値はダミー）:
   - EMBEDDING_PROVIDER / EMBEDDING_MODEL / EMBEDDING_DIM
   - EXPERIMENT_MODEL / RESEARCH_PASSCODE
10. npm run lint / npm test / npm run build を実行する。

# 制約
- 既存の /api/v1 と db/migrations を変更しない。
- 既存テストを変更しない。
- page.tsx 以外の既存画面（/experiment）を消さない。
- any を使わない。@ts-ignore を使わない。
- 外部 UI ライブラリを追加しない（lucide-react のみ）。
- 画像は使わない。アイコンは SVG（lucide）でよい。

# 完了条件
- npm run dev で / が 3 ペインで表示される。
- /api/workspace/health が 200 を返す。
- /api/v1/health が今までどおり動く。
- npm run lint / npm test / npm run build が成功する。
- git status で、変更したファイルが今回の範囲だけになっている。

# 報告
変更ファイル、追加した依存、実行したコマンド、build の結果、残課題を 10 行以内で報告してください。
```

---

## 6.5 P1' のプロンプト（P0' 完了後）

> **2026-12-04 追記（修正済み）**
> 次の 4 点は P0' 後に修正済み。Cline は差分を確認し、既に直っていれば触らない。
> - `.gitattributes` の heredoc 行
> - `typecheck` / `check` scripts
> - `.env.example` と health の `deepseek-flash`
> - mock step code `01`〜`05`

```text
あなたは AIvengers の実装者です。P0' が完了したので、P1' として新設計の DB と読み取り API を追加してください。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §3（新テーブル）と §5（フェーズ）
- docs/Aivengers_卒業研究設計書.md の §6.3（DDL）と §6.5（シード）
- 既存の db/migrations/0011_*.sql、scripts/migrate.mjs、src/lib/db.ts、src/lib/api/repository.ts
- 既存の src/lib/workspace/mock.ts（step の code を確認）

# 前提
- ブランチ: feat/workspace-v2
- 既存の /api/v1、db/migrations/0001〜0011、既存テスト、docs/design は変更しない。
- 新テーブルはすべて ws_ 接頭辞。既存の projects / messages / artifacts などとは結合しない。
- DB は既存の src/lib/db.ts（pg）を使う。postgres パッケージは追加しない。
- .env / .env.local は編集しない。.env.example だけ更新する。
- SQL はパラメータ化する。any / @ts-ignore を使わない。

# 今回の範囲（P1' のみ）
1. （修正済み・確認のみ）`.gitattributes` に heredoc 行が残っていないことを確認する。既に直っていれば触らない。
2. （修正済み・確認のみ）package.json に `typecheck` / `check` があることを確認する。既に直っていれば触らない。
3. db/migrations/0012_workspace_core.sql を作る:
   - 先頭: create extension if not exists vector; create extension if not exists pg_trgm;
   - 設計書 §6.3 の DDL を ws_ 接頭辞に置換して作成する。
   - 対象: ws_projects / ws_steps / ws_documents / ws_chunks / ws_conversations /
     ws_messages / ws_runs / ws_run_steps / ws_citations / ws_artifacts / ws_decisions /
     ws_participants / ws_experiment_sessions / ws_experiment_events /
     ws_sus_responses / ws_evaluations
   - 必須の差分:
     * ws_experiment_sessions に position int not null check (position between 1 and 4)
     * ws_evaluations の 4 観点は accuracy / evidence / comprehensiveness / consistency
     * ws_citations.chunk_id は on delete set null
     * ws_conversations.experiment_session_id は ws_experiment_sessions を参照
     * ws_chunks.embedding は vector(384)
     * ws_experiment_events.event_uid は unique
     * FK は ws_ 内で完結させる
   - `alter database` は入れない（マイグレーションはトランザクション内で実行されるため）。
   - schema_migrations は作らない（scripts/migrate.mjs が既に作る）。
   - updated_at のトリガは、既存の set_updated_at() と衝突しないよう ws_touch_updated_at を新設し、
     ws_projects / ws_conversations / ws_artifacts にだけ付ける。
4. scripts/seed-workspace.mjs を作る:
   - ws_projects に「AIvengers」を 1 件（既にあればスキップ）
   - ws_steps に 5 件（ordinal 1〜5、2 番目を active）
   - fixtures/order-system-spec.md を ws_documents に投入
   - 見出し（# / ## / ###）で簡易チャンク化し、ws_chunks に保存（embedding は NULL）
   - ws_decisions に D-01 / D-02
   - 何度実行しても重複しない（on conflict / where not exists）
5. package.json に "db:seed:workspace": "node --env-file=.env scripts/seed-workspace.mjs" を追加。
6. src/lib/workspace/repository.ts:
   - import 'server-only'
   - getWorkspaceContext() を実装。ws_projects の先頭 1 件、ws_steps、ws_documents、
     ws_decisions を返す。型を export する。
   - 既存の query() を使う。
7. src/app/api/workspace/context/route.ts:
   - GET で getWorkspaceContext() を返す。
   - プロジェクトが無ければ 404、例外は 500（{ error: { code, message } }）。
   - `export const dynamic = 'force-dynamic'` を付ける。
8. （修正済み・確認のみ）health の fallback と .env.example が `deepseek-flash` であることを確認する。既に直っていれば触らない。
9. （修正済み・確認のみ）mock.ts の step code が `01`〜`05` であることを確認する。既に直っていれば触らない。

# 制約
- 既存の db/migrations 0001〜0011 を編集しない。
- 既存の /api/v1 と既存テストを変更しない。
- UI の構造・色は変えない（step code の表示だけ）。
- 画像・外部ライブラリを追加しない。
- ws_ テーブルに既存データを移行しない（新規の研究用データとして扱う）。

# 完了条件
- npm run db:migrate が成功し、0012 が適用される。
- npm run db:seed:workspace が成功し、2 回実行しても件数が増えない。
- npm run db:check が成功する。
- psql で ws_projects 1 / ws_steps 5 / ws_documents 1 / ws_chunks 5 以上。
- curl http://localhost:3000/api/workspace/context が 200 で project / steps / documents / decisions を返す。
- /api/v1/health が今までどおり 200。
- npm run typecheck / npm run lint / npm test / npm run build が成功する。
- git status で、変更が今回の範囲だけになっている。

# 報告
適用した migration、ws_* の件数、context API の出力、既存テーブルの件数が変わっていないこと、
実行したコマンドと build の結果を 10 行以内で報告してください。
```

## 6.6 P2' のプロンプト（P1' 完了後）

```text
あなたは AIvengers の実装者です。P2' として、P1' で作った context API を UI に接続し、
読み込み中・空・エラーの状態と、1024px までのレスポンシブを実装してください。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §2（共存ルール）と §5（P2'）
- docs/Aivengers_卒業研究設計書.md の §4.3（レイアウト）、§4.7（状態）、§4.9（レスポンシブ）、§4.10（a11y）
- 既存の src/app/page.tsx、src/components/workspace/*、src/lib/workspace/repository.ts

# 前提
- ブランチ: feat/workspace-v2
- context API は GET /api/workspace/context で動作済み。DB は ws_ にシード済み。
- チャット API・SSE・DB 書き込みはまだ実装しない。回答カードは P0' のモックのまま。
- 既存の /api/v1、migrations、既存テスト、/experiment は変更しない。
- 色・トークン・3 ペインの構造は維持する。

# 今回の範囲（P2' のみ）
1. src/app/page.tsx を async Server Component にし、connection() と getWorkspaceContext() で
   初期データを取得して WorkspaceShell に渡す。context が null なら空状態を表示する。
2. src/app/loading.tsx と src/app/error.tsx を追加する。
   - loading: 3 ペインのスケルトン（左 272 / 中央 / 右 356）。
   - error: 「読み込みに失敗しました」＋再試行（reset）。
3. WorkspaceShell / TopBar / LeftRail / ChatPanel / ContextPanel を props で context を受け取る形にする。
   - プロジェクト名・工程・資料・決定事項は実データ。
   - 回答・引用・実行帯は mockAnswer のまま（P3' で差し替える）。
   - context が null のときは、中央に「プロジェクトがありません」と
     `npm run db:seed:workspace` の案内を出す。
4. レスポンシブ:
   - 1280px 以上: 左 272 / 中央 / 右 356 の 3 ペイン。
   - 1024〜1279px: 右パネルをドロワー化（TopBar のボタンで開閉）。
   - 1024px 未満: 左パネルもドロワー化。中央は 1 カラム。
   - どの幅でも横スクロールを出さない（main の min-w-[600px] を見直す）。
   - ドロワーは背景クリックと Esc で閉じる。
5. TopBar のビュー切替と ContextPanel のタブを、span から button に変更する。
   - 選択状態は aria-current / aria-selected で示す。
   - 未実装のビューは押しても何も起きない旨を title で示す（画面遷移は P6'）。
6. a11y:
   - ドロワーに aria-label、背景に閉じるボタン。
   - loading は aria-busy、error は role="alert"。
   - 既存の skip link / focus ring / reduced motion を維持する。
7. npm run check / npm run build を実行する。

# 制約
- context API のレスポンス形を変えない。
- DB スキーマ・migrations を変更しない。
- 新しい外部ライブラリを追加しない。
- 回答カードの中身（文案・引用）を変えない。
- 既存の /experiment と /api/v1 を触らない。

# 完了条件
- 1600 / 1280 / 1024 / 768px で横スクロールが出ない。
- 1280px 未満で右パネルがドロワーになり、Esc と背景クリックで閉じる。
- 1024px 未満で左パネルもドロワーになる。
- context が null のとき空状態、DB エラー時に error.tsx が出る。
- キーボードでドロワーの開閉ができる。
- npm run check / npm run build が成功する。

# 報告
変更ファイル、確認した画面幅、ドロワーの開閉、空/エラー状態の確認方法、残課題を 10 行以内で報告してください。
```

## 6.7 P3' のプロンプト（P2' 完了後）

```text
あなたは AIvengers の実装者です。P3' として、単一の専門 AI とのチャットを実装してください。
RAG・マルチエージェント・実験モードはまだ入れません。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §5（P3'）
- docs/Aivengers_卒業研究設計書.md の §7.4（API-06）、§7.5（SSE）、
  §8.1（モデル）、§8.3.1（共通プロンプト）、§8.8（失敗時）
- 既存の src/lib/ai/deepseek.ts、src/lib/db.ts、src/lib/workspace/repository.ts、
  src/components/workspace/ChatPanel.tsx

# 前提
- ブランチ: feat/workspace-v2。P2' の UI と context API は動作済み。
- ws_conversations / ws_messages / ws_runs / ws_run_steps は 0012 で作成済み。
- 既存の /api/v1、migrations、既存テスト、/experiment は変更しない。
- .env / .env.local は編集しない。モデルは DEEPSEEK_MODEL（現在 deepseek-flash）。
- 回答は単一の専門 AI（既定は architect）。マルチは P4'、RAG は P5'。

# 今回の範囲（P3' のみ）
1. src/lib/ai/deepseek.ts:
   - streamChatCompletion の StreamChunk に reasoning?: string を追加し、
     delta.reasoning_content を読む。
   - options に thinking?: boolean、reasoningEffort?: 'low' | 'high' | 'max' を追加。
     未指定時は今までと同じリクエスト（既存テストを壊さない）。
2. src/lib/workspace/chat-repository.ts:
   - getOrCreateConversation(projectId): 最新の会話を返す。無ければ作成。
   - listMessages(conversationId): user / assistant を時系列で返す。
   - createMessage(...), createRun(...), finishRun(...), createRunStep(...)。
   - query / withTransaction を使い、SQL はパラメータ化する。
3. src/app/api/workspace/chat/route.ts:
   - POST。zod で { conversationId?, projectId, message, expertId } を検証。
   - user メッセージを保存 → ws_runs を running で作成 → SSE を返す。
   - SSE: run / reasoning / delta / done / error（§7.5）。
   - 完了時に assistant メッセージ、run の usage、run_steps を保存する。
   - request.signal で中断し、部分回答を status='aborted' で保存する。
   - 失敗時は error イベントと runs.status='error'。
4. src/hooks/useChatStream.ts:
   - POST → ReadableStream → SSE パース。AbortController で停止。
5. src/components/workspace/ChatPanel.tsx を 'use client' にし、実データに差し替える:
   - props で初期メッセージを受け取る。
   - Composer を有効化。⌘↵ 送信、停止、再試行、自動スクロール。
   - 回答本文は react-markdown + remark-gfm で表示（raw HTML は無効）。
   - 実行中は送信不可、停止ボタン、エラー表示。
   - 引用・AgentRunStrip は P3' では単一 AI の 1 件だけ表示（5 体は P4'）。
6. src/app/page.tsx:
   - getWorkspaceContext に加えて、getOrCreateConversation / listMessages を呼び、
     ChatPanel に初期メッセージを渡す。
7. src/lib/workspace/chat-sse.test.ts:
   - SSE のパース（delta / reasoning / done / error）を純関数としてテストする。

# 制約
- 既存の /api/v1、db/migrations、既存テスト、/experiment を変更しない。
- RAG（ws_documents / ws_chunks）をまだ使わない。
- マルチエージェントをまだ実行しない（agent_count=1）。
- 質問本文をログに出さない。API キーをクライアントに出さない。
- any / @ts-ignore を使わない。

# 完了条件
- 画面から質問すると SSE で回答が表示される。
- リロードしても会話が復元される。
- 停止すると部分回答が残り、ws_runs.status='aborted' になる。
- API キー未設定・429・タイムアウトで、UI にエラーと再試行が出る。
- ws_messages / ws_runs / ws_run_steps に保存される。
- npm run check / npm run build が成功する。
- /api/v1/health が 200 のまま。

# 報告
SSE のイベント順、保存された message / run の件数、停止時の状態、
確認したエラー、残課題を 10 行以内で報告してください。
```

## 6.8 P4' のプロンプト（P3' 完了後）

```text
あなたは AIvengers の実装者です。P4' として、5 体の専門 AI によるマルチエージェント実行を追加してください。
RAG・実験モードはまだ入れません。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §5（P4'）
- docs/Aivengers_卒業研究設計書.md の §8.2（専門 AI）、§8.3（プロンプト）、§8.6（編成）
- 既存の src/lib/workspace/agents.ts、prompts.ts、chat-repository.ts、
  src/app/api/workspace/chat/route.ts、src/hooks/useChatStream.ts、ChatWorkspace.tsx

# 前提
- ブランチ: feat/workspace-v2。P3' の単一 AI チャット（SSE・保存・停止）は動作済み。
- ws_runs / ws_run_steps は 0012 で作成済み。agent_count と mode を使う。
- 既存の /api/v1、migrations、既存テスト、/experiment は変更しない。
- 単一 AI モードを壊さない。mode='single' は今までどおり。
- 回答は 5 体: planner → architect → engineer → critic → integrator。

# 今回の範囲（P4' のみ）
1. src/lib/workspace/orchestrator.ts:
   - runWorkspaceAgents({ context, question, history, signal, onEvent }) を実装。
   - 順序は planner → architect → engineer → critic → integrator（固定）。
   - 各段に、プロジェクト情報・決定事項・質問・前段の出力（最大 1,200 字）を渡す。
   - 検証 AI には企画・設計・実装の 3 出力を渡す。
   - 統合 AI には 4 出力を渡し、結論→根拠→対立→次アクションでまとめさせる。
   - 各段の出力・tokens・latency を返す。失敗した段は failed として続行し、
     統合 AI に「その段は失敗した」と伝える。全段失敗時だけエラー。
   - AbortSignal で中断できる。
2. src/app/api/workspace/chat/route.ts:
   - request に mode: 'single' | 'multi' を追加（既定 single）。
   - multi のとき ws_runs を mode='multi', agent_count=5 で作成。
   - SSE に agent イベント（{ expertId, ordinal, status: start|done|failed|skipped }）を追加。
     delta / reasoning は expertId 付きで流す。
   - 5 件の ws_run_steps を保存。assistant メッセージは統合 AI の最終回答。
   - usage は 5 回分の合計。失敗時も部分結果を保存する。
   - 単一モードの挙動・保存形式は変えない。
3. src/lib/workspace/chat-sse.ts と useChatStream.ts:
   - agent イベントをパースし、エージェントごとの状態を保持する。
   - 既存の run / reasoning / delta / done / error は維持。
4. ChatWorkspace.tsx:
   - モード切替（単一 AI / マルチエージェント）を追加。既定はマルチ。
   - 5 体の実行帯（待機 / 実行中 / 完了 / 失敗 / スキップ）と所要時間を表示。
   - 途中の専門 AI の出力は折りたたみの「議論ログ」に表示し、
     最終回答は統合 AI の回答カードに表示する。
   - 実行中は送信不可、停止可。停止時は部分結果を保存。
5. src/lib/workspace/orchestrator.test.ts:
   - 順序、前段出力の切り詰め、1 体失敗時の継続、全滅時のエラーをテストする。
6. ChatWorkspace の「マルチ ON/OFF」と左レールの表示を一致させる。
   左レールのスイッチを操作可能にするか、表示だけ同期する（P4' ではどちらでもよい）。

# 制約
- RAG（ws_documents / ws_chunks）を使わない。
- 実験条件（A〜D）はまだ入れない。condition は NULL のまま。
- 既存の単一 AI モードを壊さない。
- 既存の /api/v1・migrations・既存テスト・/experiment を変更しない。
- any / @ts-ignore を使わない。
- 5 体を並列実行しない（順次）。

# 完了条件
- マルチで 5 体が順に実行され、run_steps が 5 件保存される。
- 1 体を強制失敗させても、統合 AI の回答が返る。
- 停止で部分結果が保存され、status='aborted' になる。
- 単一 AI モードが今までどおり動く。
- npm run check / npm run build が成功する。
- /api/v1/health が 200 のまま。

# 報告
5 体の所要時間、run_steps の件数、失敗時の挙動、単一モードの回帰、
残課題を 10 行以内で報告してください。
```

## 6.9 P5' のプロンプト（P4' 完了後）

```text
あなたは AIvengers の実装者です。P5' として RAG（資料検索・引用）を実装してください。
実験条件（A〜D）はまだ入れません。

# 最初に読む
- docs/Aivengers_新設計_移行計画.md の §5（P5'）
- docs/Aivengers_卒業研究設計書.md の §8.5（RAG）、§7.4（API-04/06）、§9.1（条件 C/D の前提）
- 既存の src/lib/workspace/repository.ts、chat-repository.ts、chat-sse.ts、
  route.ts、ChatWorkspace.tsx、ContextPanel.tsx、fixtures/order-system-spec.md

# 前提
- ブランチ: feat/workspace-v2。P4' の単一/マルチチャットは動作済み。
- ws_documents / ws_chunks は 0012 で作成済み。seed で 18 chunks（embedding NULL）が入っている。
- 既存の /api/v1、migrations 0001〜0012、既存テスト、/experiment は変更しない。
- 外部の埋め込み API は使わない。ローカルの multilingual-e5-small（384 次元）を使う。

# 今回の範囲（P5' のみ）
1. 依存と設定:
   - npm i @huggingface/transformers
   - next.config.ts に serverExternalPackages: ["@huggingface/transformers"]
   - .env.example に EMBEDDING_PROVIDER / EMBEDDING_MODEL / EMBEDDING_DIM を追加（実値は .env.local）
2. src/lib/workspace/rag.ts:
   - chunkDocument（見出し対応、400〜700字、80字オーバーラップ）
   - embed（passage: / query: の接頭辞、L2 正規化、384 次元）
   - hybridSearch（pgvector 上位20 + pg_trgm 上位20 を RRF k=60 で統合、上位6件）
   - buildSources / parseCitations / citationCoverage
3. scripts/reindex-workspace.mjs:
   - 既存の ws_documents をチャンク化し直し、ws_chunks を更新
   - 埋め込みを付与（失敗時は embedding NULL のまま語彙検索）
   - package.json に db:reindex:workspace を追加
4. /api/workspace/documents:
   - GET 一覧、POST 取り込み（title/kind/content、2MB、md/txt/paste）
   - DELETE、POST /[id]/reindex
   - 取り込み時にチャンク化＋埋め込み。失敗しても status='ready' で語彙検索のみ。
5. /api/workspace/chat:
   - request に useRag: boolean を追加。
   - useRag=true なら質問で hybridSearch し、<sources> を組み立てる。
   - 単一・マルチの全エージェントに同じ sources を渡す。
   - 完了時に ws_citations を保存し、SSE の citations イベントを done の前に送る。
   - done に coverage を追加。
6. 引用の復元:
   - listMessages で ws_citations を assistant メッセージに付与する。
   - ChatWorkspace の回答本文で [n] を引用チップとして表示し、右パネルと連動させる。
   - ContextPanel を実データの citations / coverage に差し替える。
   - 右パネルと ChatWorkspace の間で最新引用を共有するため、
     WorkspaceAnswerProvider（client context）を追加するか、同等の仕組みを入れる。
7. RAG の ON/OFF:
   - コンポーザーに「RAG」トグルを追加。既定は ON。
   - 資料が 0 件、または埋め込み不可の場合は「語彙検索のみ」と表示。
8. テスト:
   - chunkDocument / RRF / parseCitations / coverage の単体テスト。
   - fixtures/eval-rag.json の 12 問で hit@6 を測る scripts/eval-rag.ts。
9. 既存の ContextPanel の「引用は P5' で実装」プレースホルダを削除し、実データ表示に置き換える。

# 制約
- 実験条件 A〜D はまだ入れない（condition は NULL のまま）。
- 回答本文・資料本文をログに出さない。
- 引用番号は 1 始まりで sources と一致させる。範囲外は捨てる。
- RAG が失敗してもチャットは止めない（語彙検索または RAG なしで続行）。
- 既存の単一/マルチの動作を壊さない。

# 完了条件
- 資料を取り込み、再インデックスできる。
- RAG ON の質問で引用が付き、右パネルに原文が出る。
- 引用チップを押すと該当カードが分かる。
- 引用 0 件なら「根拠なし」表示。
- マルチでも同じ sources が使われ、run_steps が保存される。
- npm run check / npm run build が成功する。
- scripts/eval-rag.ts の hit@6 が 0.8 以上。

# 報告
取り込んだ資料、chunks 数、引用の確認、hit@6、マルチでの sources、
実行したコマンドと build の結果を 10 行以内で報告してください。
```

## 6.10 P6' のプロンプト（P5' 完了後）

```text
あなたは AIvengers の実装者です。P6' として、資料ライブラリ UI・成果物・決定事項・タスク分解を実装してください。
実験条件（A〜D）はまだ入れません。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §5（P6'）
- docs/Aivengers_卒業研究設計書.md の §3.2（F-06/F-07/F-08）、§4.4（S-02/S-03）、§8.3.8（JSON）
- 既存の documents API、documents-repository、ChatWorkspace、ContextPanel、LeftRail、chat-repository

# 前提
- ブランチ: feat/workspace-v2。P5' の RAG・引用は動作済み。
- 既存の /api/v1、migrations、既存テスト、/experiment は変更しない。
- 新規外部ライブラリは追加しない。
- 回答の「成果物に保存」「決定にする」を実際に動かす。

# 今回の範囲（P6' のみ）
1. /library（S-02）:
   - 資料一覧（タイトル、kind、文字数、chunks、embedding 有無、状態、更新日）
   - 追加（md/txt/paste。タイトルと本文。2MB 制限）
   - 再インデックス、削除（確認ダイアログ）
   - 空状態・処理中・失敗の表示
   - 左レールの「最近の資料」から /library へ移動できるようにする
2. /artifacts（S-03）:
   - タブ: 成果物 / 決定事項 / タスク
   - 成果物の一覧・詳細・編集・削除
   - 決定事項の一覧・追加・状態変更（提案/合意/却下）
   - 空状態
3. ANSWER のアクション:
   - 「成果物に保存」→ タイトル・kind を決めて保存
   - 「決定にする」→ code（D-01 連番）・本文・理由を保存
   - 「コピー」を実装
4. ContextPanel:
   - 決定タブを実装（現在は disabled）
   - 成果物タブは S-03 へのリンク、または簡易一覧
5. タスク分解:
   - POST /api/workspace/tasks/breakdown（元メッセージ ID から JSON を生成）
   - zod 検証、失敗時 1 回再生成、それでも失敗なら 422
   - タスク表の編集、Markdown / CSV 出力
6. テスト:
   - code 採番（D-01 連番）の単体テスト
   - JSON スキーマの単体テスト
   - 可能なら成果物・決定の CRUD 結合テスト

# 制約
- 実験条件はまだ入れない（condition NULL のまま）。
- 質問本文をログや CSV に出さない。
- 成果物・決定の削除は確認ダイアログを挟む。
- 資料の本文をログに出さない。
- 既存の RAG・引用表示を壊さない。

# 完了条件
- /library から資料を追加・再インデックス・削除できる。
- 回答から成果物・決定を保存でき、/artifacts で編集できる。
- 決定コードが D-01 から連番になる。
- タスク分解が JSON で返り、Markdown / CSV にできる。
- 空状態・エラー状態が表示される。
- npm run check / npm run build が成功する。
- /api/v1/health が 200 のまま。

# 報告
追加した画面、CRUD の確認、コード採番、タスク JSON、
実行したコマンドと build の結果を 10 行以内で報告してください。
```

## 6.11 P7' のプロンプト（P6' 完了後）

```text
あなたは AIvengers の実装者です。P7' として、被験者実験モードと研究ダッシュボードを実装してください。

# 最初に読む
- docs/AIvengers_新設計_移行計画.md の §5（P7'）
- docs/Aivengers_卒業研究設計書.md の §9（実験・評価）、§7.4（API-12/13/14）、
  §4.4（S-04/S-05）、§12.6（受入）
- 既存の ws_participants / ws_experiment_sessions / ws_experiment_events /
  ws_sus_responses / ws_evaluations、chat route、repository、WorkspaceShell

# 前提
- ブランチ: feat/workspace-v2。P6' までの対話・RAG・成果物は動作済み。
- 実験条件 A〜D はまだ未実装。condition は NULL のまま。
- 既存の /api/v1、migrations、既存テストは変更しない。
  旧 /experiment のテストページは /experiment/legacy に退避し、/experiment は新しい実験画面に置換する。
- 被験者の質問本文はイベント payload / CSV に保存しない。
- 既存の /api/v1・migrations 0001〜0012 を変更しない。

# 今回の範囲（P7' のみ）
1. src/lib/workspace/experiment-conditions.ts:
   - 設計書 §9.3 の直交ラテン方格（CONDITION_ROWS / TASK_ROWS）
   - assignSessions(orderIndex) → 4 セッション（condition / taskNo / position）
   - 単体テストで、order 0〜3 の条件・課題・position が重複しないことを確認
2. 参加者 API:
   - POST /api/workspace/experiment/participants（P01 から採番、order_index = count % 4）
   - GET /api/workspace/experiment/participants/[code]（4 セッション、次セッション、SUS 有無）
   - POST /api/workspace/experiment/events（最大50件、event_uid で冪等、payload 許可キーのみ）
   - POST /api/workspace/experiment/sus（10問、SUS 採点、upsert）
   - POST /api/workspace/experiment/sessions/[id]/purge（会話削除）
3. /experiment（新しい実験画面）:
   - コード入力 → 同意 → 教示 → 課題（4条件）→ SUS → 終了
   - タイマーはサーバーの started_at から計算。1課題6分。時間切れで自動保存。
   - 質問回数 10 回まで。condition はサーバーで強制。
   - リロード復元（sessionStorage + API）
   - 中断確認
   - /experiment を新画面に置換する。旧テストページは /experiment/legacy に移動し、
     既存の logger / useStepLog の動作確認用として残す。
4. イベント:
   - src/lib/workspace/experiment-client.ts（localStorage キュー、30秒/オンライン復帰で送信）
   - payload は §9.4 の許可キーのみ。自由文・質問本文・回答本文を入れない。
   - 送信失敗時も操作を止めない。
5. chat route の実験連携:
   - request に experimentSessionId を追加。
   - active なセッションのみ受け付け、condition から mode / useRag を強制上書きする。
   - 条件 A: 汎用単一 AI（general）、RAG なし、マルチなし
   - 条件 B: 専門 AI 1 体、RAG なし、マルチなし
   - 条件 C: 専門 AI 1 体、RAG あり、マルチなし
   - 条件 D: マルチ、RAG あり
   - 会話に experiment_session_id を保存する（purge 用）。
6. /research（S-05）:
   - KPI（登録被験者 / 完了セッション / 平均所要時間 / SUS 平均）
   - 条件別の比較、工程別滞在時間、セッション一覧
   - ルーブリック入力（4観点、R1/R2）
   - CSV エクスポート（events / summary、BOM、CRLF）
   - RESEARCH_PASSCODE がある場合は簡易ゲート
7. テスト:
   - conditions / SUS / CSV / event payload の単体テスト
   - P01 の 4 条件通しは手動確認

# 制約
- 条件をクライアントから変更できないようにする。
- 研究用 CSV に messages.content を含めない。
- 既存の単一/マルチ/RAG の通常利用を壊さない。
- 新規外部ライブラリを追加しない。

# 完了条件
- P01 で 4 条件を順に実施でき、リロードで残り時間・質問回数が復元される。
- events が DB に入り、CSV と件数が一致する。
- SUS が保存され、ダッシュボードに反映される。
- 条件 A〜D で mode / RAG / マルチがサーバー側で切り替わる。
- npm run check / npm run build が成功する。
- /api/v1/health が 200 のまま。

# 報告
P01 の通し結果、condition / run_steps / events の件数、SUS、CSV、
条件の強制方法、残課題を 10 行以内で報告してください。
```

## 6.12 P8' のプロンプト（P7' 完了後）

```text
あなたは AIvengers の実装者です。P8' として、仕上げ・アクセシビリティ・E2E・デモ準備を行ってください。

# 最初に読む
- docs/Aivengers_新設計_移行計画.md の §5（P8'）
- docs/Aivengers_卒業研究設計書.md の §12（受入）、§13（リスク）、§14（デモ）
- 既存の README、package.json、ChatWorkspace、AnswerSaveDialog、ConfirmDialog、
  ContextPanel、experiment/page.tsx、research/page.tsx

# 前提
- P7' まで動作済み。実験データ（P01）は消さず、必要なら別の検証用 DB で作業する。
- 新規外部ライブラリは原則追加しない。E2E を入れる場合だけ Playwright を devDependency に追加する。
- 既存の /api/v1、migrations、既存テストを変更しない。

# 今回の範囲（P8' のみ）
1. アクセシビリティ:
   - AnswerSaveDialog / ConfirmDialog のフォーカストラップ、Esc 閉じ、初期フォーカス、復帰
   - ContextPanel / ArtifactsWorkspace のタブを矢印キーで移動
   - 主要画面の skip link、見出し階層、コントラスト、aria-busy
   - キーボードだけで「質問→引用→保存→決定」を通す
2. UX:
   - ChatWorkspace を 3〜4 ファイルに分割（表示・メッセージ・入力・実行帯）
   - 決定本文の編集 UI（PATCH は実装済み）
   - エラー時の再試行導線、空状態、読み込み中のスケルトン
   - モバイル 390px で 3 ペインがドロワーで操作できることを確認
3. E2E（可能なら Playwright、難しければ手動チェックリスト）:
   - 初回起動 → ログイン不要で質問 → SSE 回答 → リロード
   - RAG ON → 引用チップ → 右パネル原文
   - マルチ → 5 体の実行帯 → リロード復元
   - 成果物保存 → /artifacts 編集 → 決定 D-xx → タスク分解
   - /experiment の 1 セッション（6 分タイマーは短縮設定 or 手動）
   - /research のパスコード、CSV ダウンロード
4. ドキュメント:
   - README にセットアップ、env、DB、seed、check、build、実験手順、データ削除
   - デモ用の 3 分シナリオ
   - 既知の制約（タスク案はクライアント状態、埋め込み初回 DL など）
5. 仕上げ:
   - console.error / 未処理 Promise の確認
   - 画像・アイコンの不足、表記ゆれ（AIvengers）
   - 実験前のデータクリア手順（P01 を消すか残すか明記）
6. 受入:
   - npm run check / npm run build
   - /api/v1/health 200
   - 主要 5 画面のスクリーンショット

# 制約
- 実験条件のサーバー強制を弱めない。
- 質問本文・回答本文を研究 CSV / イベントに入れない。
- 既存の RAG・引用・マルチ・実験を壊さない。

# 完了条件
- キーボードだけで主要操作が完了する。
- E2E または手動チェックリストの結果が残っている。
- README だけで第三者が起動・実験・デモできる。
- check / build / health が成功する。

# 報告
修正した a11y、分割したファイル、E2E の結果、README の追加、
残課題を 10 行以内で報告してください。
```

## 7. リスクと戻し方

| リスク | 対策 |
|---|---|
| 新 UI が間に合わない | 既存 `/api/v1` と DB は無傷。`git checkout main` で即戻せる |
| 既存テストが壊れる | 各フェーズで `npm test` を実行。壊れたら新設計側を直す |
| DB マイグレーションの衝突 | `0012` 以降の新ファイルのみ。既存ファイルは編集しない |
| Tailwind のトークンが効かない | 既存の `@tailwindcss/turbopack` 設定を維持。`@theme` の書き方を §4.6 に合わせる |
| Next 16 のキャッシュ | 新ページはクライアント fetch を基本にし、DB をサーバーで読む場合は `force-dynamic` |
| 1 月に間に合わない | P5（RAG）と P7（実験）を最優先。P6 は落とせる |

---

## 8. 最初のチェックリスト

- [ ] `git branch --show-current` が `feat/workspace-v2`
- [ ] `npm run db:check` が成功（DB は起動済み）
- [ ] `docs/Aivengers_新設計_移行計画.md` がリポジトリにある
- [ ] Cline の設定が OpenAI Compatible / `deepseek-flash`
- [ ] P0' のプロンプトを貼った
- [ ] `npm run build` が通った
- [ ] `/` の 3 ペインを目視した
