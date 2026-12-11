# API仕様・リクエスト形式（#1780）

- 対象：AivengersのNext.js画面と、AI・DBの間のAPI
- 版：2026-12-03 初版
- ねらい：フロント担当（河野）とAI担当（山口）が同じ仕様を参照できるようにする
- 関連：#1779（画面）、#1783（DB）、#3385（プロジェクト・工程・共有コンテキストのDB追加）、#1827（操作ログ）、#1777（AI役割）

> この文書は設計です。実装は `src/app/api/v1/**/route.ts` を想定しています。
> APIの提供元は **DeepSeek**（OpenAI互換）です。APIキーは取得済みですが、**サーバー側の環境変数のみ**に置き、クライアントへ渡しません。

---

## 1. スコープ

### 1.1 対象

- プロジェクト、工程、チャット、メッセージ、成果物、専門AI、共有コンテキストのAPI
- DeepSeekへの問い合わせ、ストリーミング、エラー処理
- 操作ログCSV（S8）の入出力方針
- フロントとAI担当の間のリクエスト／レスポンス形式

### 1.2 対象外

- 認証・権限管理（#1813）。Mustではログインなし、固定ユーザーで動かす
- 本番デプロイ、監視、スケール
- 課金・利用量の管理
- 管理画面（専門AIの本格編集など）

---

## 2. 前提構成

| 項目 | 決定 |
|---|---|
| フロント | Next.js 16 App Router / React 19 / TypeScript |
| API | Next.js Route Handlers（`src/app/api/v1/**/route.ts`） |
| DB | PostgreSQL 17 + pgvector（#1774/#1783） |
| AI | DeepSeek OpenAI互換 API |
| 認証 | Mustではなし。`DEMO_USER_ID` の固定ユーザー |
| APIバージョン | `/api/v1` |
| 文字コード | UTF-8 / JSON |
| ID | UUID（`event_logs.log_id` のみ連番） |
| 日時 | ISO 8601（オフセット付き、例 `2026-12-03T10:00:00+09:00`） |

### 2.1 画面との対応

| 画面 | 主なAPI |
|---|---|
| S1 共通レイアウト | `/health`、`/specialists` |
| S2 チャット | `/projects/{id}/chats`、`/chats/{id}/messages`、`/chats/{id}/messages/stream`、`/projects/{id}/context` |
| S3 プロジェクト一覧・作成 | `/projects` |
| S4 プロジェクト（工程・進捗） | `/projects/{id}`、`/projects/{id}/phases` |
| S5 成果物一覧・閲覧 | `/projects/{id}/artifacts`、`/artifacts/{id}` |
| S6 ログイン | 対象外（#1813） |
| S7 AI設定 | `/specialists`、`/specialists/{id}` |
| S8 ログ出力 | `/event-logs/export`（Phase 2。本版は #1827 のクライアントCSV） |

---

## 3. 環境変数

```dotenv
# DB
DATABASE_URL=postgresql://aivengers:aivengers_dev_pw@localhost:5433/aivengers

# DeepSeek（サーバー側のみ。NEXT_PUBLIC_ を付けない）
DEEPSEEK_API_KEY=your_api_key_here
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_TIMEOUT_MS=30000
DEEPSEEK_MAX_RETRIES=1

# Must版の固定ユーザー（seed のテストユーザー）
DEMO_USER_ID=00000000-0000-4000-8000-000000000001
```

- `DEEPSEEK_API_KEY` は `.env.local` などに置き、**Gitにコミットしない**。
- ブラウザから見える `NEXT_PUBLIC_*` には絶対に置かない。
- テストはモックAIで行い、実APIキーなしで通す。
- `DEMO_USER_ID` は認証導入（#1813）までの暫定。

---

## 4. 共通仕様

### 4.1 リクエスト

- `Content-Type: application/json; charset=utf-8`
- ボディはUTF-8のJSON
- 文字列は前後の空白をトリムして検証する
- 未指定の任意項目は `null` または省略
- 配列・オブジェクトの余計なキーは無視する（400にはしない）

### 4.2 レスポンス

成功時はデータ本体を返す（`{data: ...}` のような二重ラップはしない）。

```json
{
  "id": "uuid",
  "name": "サンプルプロジェクト",
  "createdAt": "2026-12-03T10:00:00+09:00"
}
```

### 4.3 エラー形式

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "content は必須です",
    "details": [
      { "field": "content", "reason": "required" }
    ],
    "retryable": false
  }
}
```

| HTTP | code | 意味 | retryable |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | 入力不正 | false |
| 401 | `UNAUTHORIZED` | 認証なし（#1813以降） | false |
| 403 | `FORBIDDEN` | 権限なし | false |
| 404 | `NOT_FOUND` | 対象なし | false |
| 409 | `CONFLICT` | 状態の競合（工程の二重進行など） | false |
| 422 | `UNPROCESSABLE_ENTITY` | 業務ルール違反 | false |
| 429 | `RATE_LIMITED` / `AI_RATE_LIMITED` | レート制限 | true |
| 500 | `DATABASE_ERROR` / `INTERNAL_ERROR` | サーバー内部 | true |
| 502 | `AI_BAD_RESPONSE` / `AI_AUTH_ERROR` | AI応答・設定の問題 | false/true |
| 503 | `AI_UNAVAILABLE` / `AI_QUOTA_EXCEEDED` | AI一時障害・残高不足 | true/false |
| 504 | `AI_TIMEOUT` | AIタイムアウト | true |

- `details` は配列またはオブジェクト。省略可。
- 内部エラーの詳細（SQL、スタック、APIキー）は返さない。
- `X-Request-Id` を返し、サーバーログと突き合わせられるようにする。

### 4.4 ページング

一覧は `limit` と `before` を使う。

- `limit`：既定30、最大100
- `before`：この日時より前の項目を返す（排他）
- レスポンス：

```json
{
  "items": [],
  "nextCursor": "2026-12-03T09:00:00+09:00"
}
```

- これ以上ない場合は `nextCursor: null`。
- メッセージは**古い順**で返す。過去分を追加取得するときは、先頭要素の `createdAt` を `before` に渡す。

### 4.5 認証・ユーザー

- Mustでは認証なし。サーバーは `DEMO_USER_ID` を現在ユーザーとして扱う。
- すべてのプロジェクト・チャット・成果物は `user_id` で所有者を確認する。
- 他人のIDを指定した場合は `404`（存在を漏らさない）。
- #1813で `Authorization: Bearer <token>` に差し替える。APIのパス・形式は変えない。

### 4.6 べき等性

- `POST /chats/{chatId}/messages` と `/messages/stream` は、任意の `Idempotency-Key` を受け付ける。
- MVPでは未実装でもよいが、同じキーの再送で二重保存しない実装を推奨。
- ストリーミングは途中で切れた場合に備え、クライアントは同じ `Idempotency-Key` で再試行できる。

---

## 5. データモデル

JSONはcamelCase、DBはsnake_case。

### 5.1 Project

```json
{
  "id": "uuid",
  "name": "タスク管理アプリ",
  "description": "卒研の評価用",
  "currentPhaseId": "uuid",
  "phases": [],
  "createdAt": "2026-12-03T10:00:00+09:00",
  "updatedAt": "2026-12-03T10:00:00+09:00"
}
```

### 5.2 Phase

```json
{
  "id": "uuid",
  "code": "design",
  "name": "設計",
  "sortOrder": 2,
  "status": "in_progress",
  "assignee": "河野",
  "dueDate": "2026-12-10",
  "startedAt": "2026-12-03T10:00:00+09:00",
  "completedAt": null
}
```

- `status`：`not_started` / `in_progress` / `done` / `skipped`
- 既定の工程：`requirements`（要件定義）→ `design`（設計）→ `implementation`（実装）→ `test`（テスト）→ `release`（リリース）

### 5.3 Chat

```json
{
  "id": "uuid",
  "projectId": "uuid",
  "title": "要件の相談",
  "createdAt": "2026-12-03T10:00:00+09:00",
  "updatedAt": "2026-12-03T10:00:00+09:00"
}
```

### 5.4 Message

```json
{
  "id": "uuid",
  "chatId": "uuid",
  "role": "assistant",
  "specialistId": "uuid",
  "specialistName": "SE AI",
  "content": "まず要件を整理しましょう。",
  "createdAt": "2026-12-03T10:00:00+09:00",
  "usage": {
    "promptTokens": 1200,
    "completionTokens": 300,
    "latencyMs": 1800
  }
}
```

- `role`：`user` / `assistant` / `system`
- `usage` はAI応答時のみ。DBには保存せず、レスポンスで返す（必要になったらマイグレーションで列を追加）。

### 5.5 Artifact

```json
{
  "id": "uuid",
  "chatId": "uuid",
  "messageId": "uuid",
  "title": "要件定義書",
  "kind": "requirements",
  "content": "# 要件定義書\n...",
  "createdAt": "2026-12-03T10:00:00+09:00"
}
```

### 5.6 Specialist

```json
{
  "id": "uuid",
  "code": "se",
  "name": "SE AI",
  "roleDescription": "要件の整理・システム設計",
  "personality": "丁寧で具体的",
  "isActive": true,
  "sortOrder": 2
}
```

### 5.7 SharedContext

```json
{
  "id": "uuid",
  "projectId": "uuid",
  "kind": "decision",
  "content": "DBはPostgreSQLを使う",
  "updatedAt": "2026-12-03T10:00:00+09:00"
}
```

- `kind`：`decision` / `constraint`（APIから作成可能）、`summary`（サーバー内部用）

### 5.8 DBマッピング

| JSON | DB |
|---|---|
| `project.id` | `projects.id` |
| `project.currentPhaseId` | `project_phases` から導出 |
| `phase.status` | `project_phases.status` |
| `chat.projectId` | `chats.project_id` |
| `message.specialistId` | `messages.specialist_id` |
| `artifact.kind` | `artifacts.kind` |
| `specialist.systemPrompt` | `specialists.system_prompt`（APIレスポンスには含めない） |

> `specialists.system_prompt` はサーバー内部の設定です。`GET /specialists` では返さない。

---

## 6. エンドポイント一覧

| # | Method | Path | 用途 | 画面 |
|---|---|---|---|---|
| 1 | GET | `/api/v1/health` | 稼働確認 | - |
| 2 | GET | `/api/v1/projects` | プロジェクト一覧 | S3 |
| 3 | POST | `/api/v1/projects` | プロジェクト作成 | S3 |
| 4 | GET | `/api/v1/projects/{projectId}` | プロジェクト詳細（工程含む） | S4 |
| 5 | PATCH | `/api/v1/projects/{projectId}` | 名前・説明の更新 | S4 |
| 6 | DELETE | `/api/v1/projects/{projectId}` | 論理削除 | S3 |
| 7 | GET | `/api/v1/projects/{projectId}/phases` | 工程一覧 | S4 |
| 8 | PATCH | `/api/v1/projects/{projectId}/phases/{phaseId}` | 工程の状態・担当・期日 | S4 |
| 9 | GET | `/api/v1/projects/{projectId}/chats` | チャット一覧 | S2 |
| 10 | POST | `/api/v1/projects/{projectId}/chats` | チャット作成 | S2 |
| 11 | GET | `/api/v1/chats/{chatId}` | チャット詳細 | S2 |
| 12 | PATCH | `/api/v1/chats/{chatId}` | タイトル変更 | S2 |
| 13 | DELETE | `/api/v1/chats/{chatId}` | 論理削除 | S2 |
| 14 | GET | `/api/v1/chats/{chatId}/messages` | メッセージ一覧 | S2 |
| 15 | POST | `/api/v1/chats/{chatId}/messages` | 質問→AI応答（JSON） | S2 |
| 16 | POST | `/api/v1/chats/{chatId}/messages/stream` | 質問→AI応答（SSE） | S2 |
| 17 | GET | `/api/v1/projects/{projectId}/artifacts` | 成果物一覧 | S5 |
| 18 | GET | `/api/v1/chats/{chatId}/artifacts` | チャットの成果物 | S5 |
| 19 | POST | `/api/v1/chats/{chatId}/artifacts` | 成果物保存 | S5 |
| 20 | GET | `/api/v1/artifacts/{artifactId}` | 成果物詳細 | S5 |
| 21 | GET | `/api/v1/specialists` | 専門AI一覧 | S1/S7 |
| 22 | PATCH | `/api/v1/specialists/{specialistId}` | 名前・人格・プロンプト | S7 |
| 23 | GET | `/api/v1/projects/{projectId}/context` | 共有情報 | S2 |
| 24 | POST | `/api/v1/projects/{projectId}/context` | 決定・制約の追加 | S2 |
| 25 | GET | `/api/v1/event-logs/export` | 操作ログCSV（Phase 2） | S8 |
| 26 | POST | `/api/v1/event-logs/batch` | 操作ログ同期（Phase 2） | S8 |

---

## 7. 主要APIの詳細

### 7.1 GET /health

認証なし。DBとAIの設定を確認する。APIキーやモデルの秘密情報は返さない。

```json
{
  "status": "ok",
  "db": "ok",
  "ai": {
    "provider": "deepseek",
    "model": "deepseek-chat",
    "configured": true
  },
  "version": "v1"
}
```

- DB接続不可なら `503`、`status: "degraded"`。
- AIキー未設定でもDBが動いていれば `200` で `configured: false`（画面はAI送信時にエラー表示）。

### 7.2 プロジェクト

#### GET /projects

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "タスク管理アプリ",
      "description": "",
      "currentPhaseId": "uuid",
      "updatedAt": "2026-12-03T10:00:00+09:00"
    }
  ],
  "nextCursor": null
}
```

- `deleted_at IS NULL` のみ。
- `updated_at DESC`。

#### POST /projects

```json
{
  "name": "タスク管理アプリ",
  "description": "卒研の評価用"
}
```

- `name`：1〜100文字、必須
- `description`：0〜500文字、任意
- 201でProjectを返す。
- 作成時に既定の5工程を作る（すべて `not_started`、`sort_order` 順）。
- 最初の工程を `in_progress` にするかは実装で決める。推奨は `not_started` のまま、S4で開始。

#### GET /projects/{projectId}

Projectに `phases` を含める。`currentPhaseId` は次の優先順で導出：

1. `in_progress` の工程
2. 最初の `not_started`
3. 全工程が `done` なら最後の工程

#### PATCH /projects/{projectId}

```json
{ "name": "新しい名前", "description": "..." }
```

- 指定した項目だけ更新。
- `updated_at` はトリガーで更新。

#### DELETE /projects/{projectId}

- 204。`deleted_at` を設定する論理削除。
- 子のチャット・メッセージは物理削除しない（評価ログを守る）。

### 7.3 工程

#### GET /projects/{projectId}/phases

```json
{
  "items": [
    {
      "id": "uuid",
      "code": "requirements",
      "name": "要件定義",
      "sortOrder": 1,
      "status": "done",
      "assignee": "永田",
      "dueDate": "2026-12-05",
      "startedAt": "2026-12-01T09:00:00+09:00",
      "completedAt": "2026-12-02T18:00:00+09:00"
    }
  ],
  "currentPhaseId": "uuid",
  "nextPhaseId": "uuid"
}
```

#### PATCH /projects/{projectId}/phases/{phaseId}

```json
{
  "status": "in_progress",
  "assignee": "河野",
  "dueDate": "2026-12-10"
}
```

- すべて任意。指定した項目だけ更新。
- `status` の遷移：
  - `not_started` → `in_progress` / `skipped`
  - `in_progress` → `done`
  - `done` → `in_progress`（差し戻し）
  - `skipped` → `in_progress`（再開）
- 同時に `in_progress` にできる工程は1つ。既に別の工程が `in_progress` なら `409 CONFLICT`。
- `done` にした場合は `completed_at`、`in_progress` にした場合は `started_at` を設定。
- 存在しない工程は `404`。

### 7.4 チャット

#### GET /projects/{projectId}/chats

```json
{
  "items": [
    {
      "id": "uuid",
      "projectId": "uuid",
      "title": "要件の相談",
      "createdAt": "2026-12-03T10:00:00+09:00",
      "updatedAt": "2026-12-03T10:00:00+09:00"
    }
  ],
  "nextCursor": null
}
```

- `deleted_at IS NULL`、`updated_at DESC`。

#### POST /projects/{projectId}/chats

```json
{ "title": "要件の相談" }
```

- `title` は任意。省略時は「新しいチャット」。
- 201でChatを返す。
- `project_id` と `user_id` をサーバー側で設定。

#### GET /chats/{chatId}

Chatを返す。メッセージは `/messages` で取得する（初回に全件を返さない）。

#### PATCH /chats/{chatId}

```json
{ "title": "設計の相談" }
```

- `title`：1〜100文字。

#### DELETE /chats/{chatId}

- 204。`deleted_at` を設定する論理削除。

### 7.5 メッセージ

#### GET /chats/{chatId}/messages

```json
{
  "items": [
    {
      "id": "uuid",
      "chatId": "uuid",
      "role": "user",
      "specialistId": null,
      "specialistName": null,
      "content": "要件を整理したいです",
      "createdAt": "2026-12-03T10:00:00+09:00"
    }
  ],
  "nextCursor": "2026-12-03T10:00:00+09:00"
}
```

- 古い順。`limit` は既定50、最大100。
- 過去分は `before` に先頭の `createdAt` を渡す。
- 削除済みチャットは `404`。

#### POST /chats/{chatId}/messages

```json
{
  "content": "要件を整理したいです",
  "specialistId": "uuid",
  "ignoreWarning": false
}
```

- `content`：1〜4000文字、必須
- `specialistId`：必須。`is_active = true` の専門AI
- `ignoreWarning`：任意。工程飛ばし警告を無視する場合に `true`

**処理順**

1. チャット・専門AI・工程を取得
2. 入力検証
3. 工程飛ばしチェック
   - 実装系の依頼（「実装」「コード」「プログラム」など）で、設計工程が `done` でない場合
   - `ignoreWarning` が false なら、AIを呼ばずに警告を返す
4. システムプロンプトを組み立てる
5. DeepSeekを呼ぶ
6. 成功したら、ユーザー発言とAI発言を**1トランザクションで保存**する
7. チャットの `updated_at` を更新し、タイトルが初期値なら内容から設定
8. レスポンスを返す

AI呼び出しに失敗した場合、メッセージは保存しない。画面は入力内容を保持し、ユーザーが再試行する。

**警告レスポンス（HTTP 200）**

```json
{
  "warning": {
    "type": "PHASE_SKIP",
    "message": "実装の前に設計が必要です。先に設計を進めると、手戻りを減らせます。",
    "missing": ["design"]
  },
  "userMessage": null,
  "assistantMessage": null,
  "usage": null
}
```

**成功レスポンス（201）**

```json
{
  "warning": null,
  "userMessage": {
    "id": "uuid",
    "chatId": "uuid",
    "role": "user",
    "specialistId": null,
    "specialistName": null,
    "content": "要件を整理したいです",
    "createdAt": "2026-12-03T10:00:00+09:00"
  },
  "assistantMessage": {
    "id": "uuid",
    "chatId": "uuid",
    "role": "assistant",
    "specialistId": "uuid",
    "specialistName": "SE AI",
    "content": "まず、誰が何のために使うのかを整理しましょう。",
    "createdAt": "2026-12-03T10:00:02+09:00",
    "usage": {
      "promptTokens": 1200,
      "completionTokens": 300,
      "latencyMs": 1800
    }
  },
  "usage": {
    "promptTokens": 1200,
    "completionTokens": 300,
    "latencyMs": 1800
  }
}
```

#### POST /chats/{chatId}/messages/stream

同じボディ。`Content-Type: text/event-stream` で返す。

```text
event: meta
data: {"chatId":"uuid","specialistId":"uuid"}

event: delta
data: {"text":"まず、"}

event: delta
data: {"text":"要件を整理しましょう。"}

event: done
data: {"userMessage":{...},"assistantMessage":{...},"usage":{"promptTokens":1200,"completionTokens":300,"latencyMs":1800}}
```

- 警告時は `event: warning` を送って終了。
- エラー時は `event: error` を送る。HTTPステータスは200のまま（ヘッダー送信後）だが、クライアントは `error` を表示する。
- ハートビートとして `: ping` を15秒ごとに送ってよい。
- 保存は `done` の直前または直後に行い、`done` に確定したメッセージIDを含める。
- クライアントは `fetch` + `ReadableStream` で受信する。`EventSource` はPOST不可のため使わない。

### 7.6 成果物

#### GET /projects/{projectId}/artifacts

プロジェクト内の全チャットの成果物を新しい順で返す。

```json
{
  "items": [
    {
      "id": "uuid",
      "chatId": "uuid",
      "title": "要件定義書",
      "kind": "requirements",
      "createdAt": "2026-12-03T10:00:00+09:00"
    }
  ],
  "nextCursor": null
}
```

- 一覧では `content` を返さない（サイズ削減）。
- 詳細は `GET /artifacts/{id}` で取得する。

#### GET /chats/{chatId}/artifacts

チャット内の成果物。形式は同上。

#### POST /chats/{chatId}/artifacts

```json
{
  "title": "要件定義書",
  "kind": "requirements",
  "content": "# 要件定義書\n...",
  "messageId": "uuid"
}
```

- `title`：1〜100文字
- `kind`：1〜50文字（例：`requirements` / `design` / `test`）
- `content`：1〜100,000文字
- `messageId`：任意。指定する場合は同じチャットの発言に限る（違えば `422`）。
- 201でArtifactを返す。

#### GET /artifacts/{artifactId}

`content` を含むArtifactを返す。

### 7.7 専門AI

#### GET /specialists

```json
{
  "items": [
    {
      "id": "uuid",
      "code": "pm",
      "name": "PM AI",
      "roleDescription": "プロジェクト全体の進行・タスク管理",
      "personality": "落ち着いて整理する",
      "isActive": true,
      "sortOrder": 1
    }
  ]
}
```

- `system_prompt` は返さない。
- 既定では `is_active = true` のみ。`includeInactive=true` で全件。

#### PATCH /specialists/{specialistId}

```json
{
  "name": "PM AI",
  "roleDescription": "プロジェクト全体の進行・タスク管理",
  "personality": "落ち着いて整理する",
  "systemPrompt": "あなたはPM AIです。..."
}
```

- すべて任意。空文字での上書きは `422`。
- `systemPrompt` はサーバー内部でのみ使用し、レスポンスには返さない。
- MVPではテスト用の設定画面（S7）からの利用を想定。

### 7.8 共有コンテキスト

#### GET /projects/{projectId}/context

```json
{
  "items": [
    {
      "id": "uuid",
      "kind": "decision",
      "content": "DBはPostgreSQLを使う",
      "updatedAt": "2026-12-03T10:00:00+09:00"
    }
  ]
}
```

#### POST /projects/{projectId}/context

```json
{
  "kind": "decision",
  "content": "DBはPostgreSQLを使う"
}
```

- `kind`：`decision` / `constraint`
- `content`：1〜500文字
- 201で作成した項目を返す。
- `summary` はサーバーが自動更新する内部データ。APIからは作成できない。

### 7.9 操作ログ（Phase 2）

本版の実験ログは #1827 のクライアント側 localStorage / CSV を正とする。S8はまずクライアントCSVを使う。

サーバー側に同期する場合の予約API：

#### POST /event-logs/batch

```json
{
  "events": [
    {
      "sessionId": "s_3c843b40",
      "occurredAt": "2026-12-03T10:00:00+09:00",
      "eventType": "question",
      "step": "design",
      "specialist": "se",
      "promptLength": 12
    }
  ]
}
```

- `eventType` は `session_start` / `step_enter` / `step_exit` / `question` / `session_end`
- `log_id` はDB側で採番するため受け取らない。
- 204。重複防止のため `Idempotency-Key` を推奨。

#### GET /event-logs/export

クエリ：`projectId`（任意）、`sessionId`（任意）、`from` / `to`（任意）

- `text/csv; charset=utf-8`
- BOM付きUTF-8、CRLF
- ヘッダ：`log_id,session_id,occurred_at,event_type,step,specialist,prompt_length`
- データ0件でもヘッダを返す。

---

## 8. AI連携（DeepSeek）

### 8.1 リクエスト

```http
POST {DEEPSEEK_BASE_URL}/chat/completions
Authorization: Bearer {DEEPSEEK_API_KEY}
Content-Type: application/json
```

```json
{
  "model": "deepseek-chat",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "stream": true,
  "temperature": 0.3,
  "max_tokens": 2048
}
```

- `DEEPSEEK_MODEL` は既定 `deepseek-chat`。推論モデルを使う場合は別途検証する。
- タイムアウトは `DEEPSEEK_TIMEOUT_MS`（既定30秒）。
- 自動再試行は**タイムアウトのみ**、最大 `DEEPSEEK_MAX_RETRIES`（既定1回）。
- 429 / 5xx は自動再試行しない。`retryable: true` を返し、ユーザーの再試行に委ねる。
- APIキーはサーバーのみ。ログ・レスポンス・エラーに含めない。

### 8.2 システムプロンプトの組み立て

1. 専門AIの `system_prompt`
2. `role_description` と `personality`
3. プロジェクト名、現在工程、工程一覧の状態
4. 共有コンテキスト（decision / constraint / summary）
5. 保存済み成果物のタイトル・種類（最大10件、本文は含めない）
6. 学習支援の方針（用語補足、なぜ必要かの説明、工程飛ばしの注意）
7. 直近の会話（最大20件、古い順）
8. 今回のユーザー発言

- 文字数上限を超える場合は、古い会話・成果物の要約から削る。
- 他専門AIのシステムプロンプトは混ぜない。
- 質問本文は `event_logs` に保存しない（`prompt_length` のみ）。`messages` には会話履歴として保存する。

### 8.3 ストリーミング

DeepSeekのSSEを読み、`choices[0].delta.content` を `delta` イベントとして中継する。

- `data: [DONE]` で終了。
- 途中の `usage` があれば `done` に含める。
- クライアント切断時はDeepSeek側のリクエストも中断する（`AbortController`）。

### 8.4 エラー対応

| DeepSeek | API | code | 対応 |
|---|---|---|---|
| 401 | 502 | `AI_AUTH_ERROR` | サーバー設定を確認。ユーザーには再試行不可 |
| 402 | 503 | `AI_QUOTA_EXCEEDED` | 残高不足。管理者へ |
| 429 | 429 | `AI_RATE_LIMITED` | 待って再試行 |
| 5xx | 502/503 | `AI_UNAVAILABLE` | 再試行可 |
| timeout | 504 | `AI_TIMEOUT` | 再試行可 |
| 不正JSON | 502 | `AI_BAD_RESPONSE` | 再試行可 |

---

## 9. DBの前提と実装状況

### 9.1 既存（#1783で追加済み）

`users` / `specialists` / `chats` / `messages` / `artifacts` / `event_logs`

### 9.2 追加済み（#3385 / db/migrations/0008〜0011）

- `projects`
- `project_phases`
- `shared_context`
- `chats.project_id`

### 9.3 追加したテーブル（適用済み）

```sql
-- projects
id uuid PK, user_id uuid FK users, name text, description text,
created_at timestamptz, updated_at timestamptz, deleted_at timestamptz

-- project_phases
id uuid PK, project_id uuid FK projects, code text, name text,
sort_order int, status text, assignee text, due_date date,
started_at timestamptz, completed_at timestamptz,
created_at timestamptz, updated_at timestamptz,
UNIQUE (project_id, code)

-- shared_context
id uuid PK, project_id uuid FK projects, kind text, content text,
created_at timestamptz, updated_at timestamptz

-- chats
ALTER TABLE chats ADD COLUMN project_id uuid REFERENCES projects(id);
CREATE INDEX chats_project_updated_idx ON chats (project_id, updated_at DESC)
  WHERE deleted_at IS NULL;
```

- `chats.project_id` は移行のためNULL許容。新規作成時は必須。
- seedの既存チャットはテスト用プロジェクトに紐付ける。
- `messages` のトークン数・レイテンシは、必要になったら別マイグレーションで追加する（MVPはレスポンス返却のみ）。

### 9.4 基盤の実装状況（2026-12-03）

| 領域 | 状態 |
|---|---|
| `GET /api/v1/health` | 実装済み（DB・AI設定確認） |
| `GET/POST /api/v1/projects` | 実装済み |
| `GET/PATCH/DELETE /api/v1/projects/{id}` | 実装済み |
| `GET /api/v1/projects/{id}/phases` | 実装済み |
| `PATCH /api/v1/projects/{id}/phases/{phaseId}` | 実装済み（状態遷移・二重進行ガード） |
| DeepSeekクライアント / プロンプト組み立て | 実装済み（ユニットテスト） |
| チャット・メッセージ・成果物・共有コンテキスト | 未実装（次の実装） |

`db/migrations/0001〜0011` はCIのPostgreSQLサービスで適用し、`scripts/check-db.mjs` で検証している。

---

## 10. バリデーション

| 項目 | ルール |
|---|---|
| `name` / `title` | 1〜100文字、前後空白トリム |
| `description` | 0〜500文字 |
| `content`（メッセージ） | 1〜4000文字 |
| `content`（成果物） | 1〜100,000文字 |
| `kind`（成果物） | 1〜50文字 |
| `kind`（共有情報） | `decision` / `constraint` |
| `status`（工程） | `not_started` / `in_progress` / `done` / `skipped` |
| `specialistId` | 存在し、`is_active = true` |
| `dueDate` | `YYYY-MM-DD` |
| ページング | `limit` 1〜100、`before` はISO日時 |

- バリデーションエラーは `400` または `422`。フィールド名を `details` に含める。
- SQLは必ずパラメータ化する。

---

## 11. セキュリティ・プライバシー

- APIキーは `.env.local` のみ。Git・クライアント・ログに出さない。
- Mustでは認証なしのため、**ローカル環境のみ**で動かす。外部公開しない。
- ユーザーIDは `DEMO_USER_ID` 固定。将来は #1813 でBearer認証に置き換える。
- 質問本文は操作ログに保存しない（`prompt_length` のみ）。`messages` には会話履歴として保存する。
- 成果物・会話は評価対象のため、削除は論理削除を基本とする。
- 入力はサーバー側で必ず検証する。XSSはReactのエスケープに任せるが、`dangerouslySetInnerHTML` は使わない。
- CORSは同一オリジンのみ。外部オリジンからの呼び出しは許可しない。
- エラーにSQL・スタック・APIキーを含めない。

---

## 12. 実装順とチケット

1. ~~**#3385**：projects / project_phases / shared_context / chats.project_id のマイグレーション~~（完了）
2. **#1780（本仕様）**：型定義・バリデーション・APIルートの雛形
3. **#1783**：DB接続（`pg`）とリポジトリ層
4. **DeepSeekクライアント**：`src/lib/ai/deepseek.ts`（サーバー専用）
5. **#1790 / #1791**：チャット送受信、専門AI切り替え
6. **#1794 / #1795 / #1796**：履歴・成果物の保存と一覧
7. **#1799 / #1800**：工程・進捗
8. **#1802 / #1804**：画面連携、AI間の共有
9. **#1827 / S8**：操作ログCSV（まずクライアント、必要ならサーバー同期）
10. **#1779**：画面の実装順に合わせてAPIを接続

### 12.1 実装時のファイル案

```text
src/app/api/v1/health/route.ts
src/app/api/v1/projects/route.ts
src/app/api/v1/projects/[projectId]/route.ts
src/app/api/v1/projects/[projectId]/phases/route.ts
src/app/api/v1/projects/[projectId]/phases/[phaseId]/route.ts
src/app/api/v1/projects/[projectId]/chats/route.ts
src/app/api/v1/projects/[projectId]/artifacts/route.ts
src/app/api/v1/projects/[projectId]/context/route.ts
src/app/api/v1/chats/[chatId]/route.ts
src/app/api/v1/chats/[chatId]/messages/route.ts
src/app/api/v1/chats/[chatId]/messages/stream/route.ts
src/app/api/v1/chats/[chatId]/artifacts/route.ts
src/app/api/v1/artifacts/[artifactId]/route.ts
src/app/api/v1/specialists/route.ts
src/app/api/v1/specialists/[specialistId]/route.ts
src/app/api/v1/event-logs/export/route.ts
src/lib/api/errors.ts
src/lib/api/validation.ts
src/lib/api/repository.ts
src/lib/ai/deepseek.ts
src/lib/ai/prompt.ts
```

---

## 13. テスト

- バリデーション：必須・文字数・UUID・ステータス
- エラー形式：400/404/409/422/429/502/504
- 認可：他人のプロジェクト・チャットは404
- プロジェクト作成時に5工程が作られる
- 工程の二重 `in_progress` は409
- メッセージ：警告→`ignoreWarning`→保存
- DeepSeek：モックで成功・401・429・5xx・タイムアウト・不正JSON
- ストリーミング：`delta`→`done`、途中エラー、切断
- 成果物：保存・一覧・詳細、他チャットの `messageId` は422
- DB：マイグレーション、seed、再実行
- E2E：S3→S2→S4→S5の主要導線

---

## 14. 未決事項

- 認証（#1813）の方式。Mustでは固定ユーザー。
- プロジェクト／工程の確定（#1779、12/03の設計確認）。
- 工程の切り替えを手動にするか、AIが提案するか（#1799/#1800）。
- ストリーミングをMVPに入れるか。入れる場合もJSON APIは残す。
- 操作ログのサーバー同期をいつ入れるか（#1827/S8）。
- 無料の代替APIを開発に使うか。評価実験ではDeepSeekに固定する。

---

## 付録：開発用の無料API（評価実験には使わない）

DeepSeek公式には常設の無料APIキーはなく、利用はプリペイド残高による（無料付与はアカウント次第）。開発中のUI確認だけなら、以下の無料枠が使える。**評価実験の条件を揃えるため、本番のAivengersはDeepSeekに固定する。**

| サービス | 無料枠 | OpenAI互換 | リンク |
|---|---|---|---|
| Google Gemini API | 無料枠あり（RPM/RPD制限） | あり（OpenAI互換エンドポイント） | https://aistudio.google.com/apikey |
| Groq | 無料枠あり（モデルごとの制限） | あり | https://console.groq.com/keys |
| OpenRouter | 無料モデルあり（例：DeepSeekのfree版。レート制限あり） | あり | https://openrouter.ai/keys |
| Mistral | Freeモード（クレジットカード不要、利用制限あり） | あり | https://console.mistral.ai/api-keys/ |

- 無料枠は予告なく変更される。利用前に公式の料金・レート制限ページを確認する。
- 無料APIは入力が学習に使われる場合がある。個人情報・未公開の研究成果を送らない。
- APIキーは `.env.local` に置き、Gitにコミットしない。
