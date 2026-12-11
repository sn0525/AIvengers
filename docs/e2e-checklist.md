# AIvengers E2E / 手動チェックリスト（P8'）

実施日: 2026-12-08  
環境: macOS / Chrome 158 headless、Next.js 16.4.5、Node.js 24.22.2  
E2E 用 AI: mock DeepSeek（`DEEPSEEK_BASE_URL=http://127.0.0.1:4111/v1`）。実 API キーは使っていません。  
実験データ: 既存の P01 は保持。実験フローの確認には P02 を使い、確認後に P02 のみ削除しました。

## 結果サマリ

| ID | シナリオ | 結果 | 確認内容 |
|---|---|---|---|
| E2E-01 | 初回起動 → 質問 → SSE 回答 → リロード | PASS | ログイン不要。Ctrl+Enter で送信し、SSE 回答と会話のリロード復元を確認 |
| E2E-02 | RAG ON → 引用チップ → 原文 | PASS | 引用チップ `[1]` をキーボードイベントで開き、`aria-pressed=true`、右パネルの原文表示を確認 |
| E2E-03 | マルチ → 5 体の実行帯 → リロード | PASS | 統合回答、5 体の実行帯、議論ログを確認。リロード後も run_steps から復元 |
| E2E-04 | 成果物保存 → /artifacts → 決定 D-xx → タスク分解 | PASS | 成果物・決定を保存。`/artifacts` で決定本文を編集（PATCH）。タスク分解 API が 3 チケットを返し、`ws_tickets` に保存してリロード後も復元されることを確認 |
| E2E-05 | /experiment 1 セッション | PASS | P02（画面確認用の予備）で同意→教示→開始→質問→リロード（残り時間・質問1/10・過去回答の再表示）→中断を確認。P02 は `is_pilot=true` で保持 |
| E2E-06 | /research パスコード・CSV | PASS | `RESEARCH_PASSCODE=e2e-pass` で gate 表示、正しいコードで KPI 表示。CSV は未認証401 / 認証200 |
| A11Y-01 | 保存・確認ダイアログ | PASS | 初期フォーカス（textarea / キャンセル）、Esc 閉じ、Tabトラップを実装。閉じた後にトリガーへフォーカス復帰することを確認 |
| A11Y-02 | 右パネル・成果物タブ | PASS | `←` `→` `↑` `↓` `Home` `End` で移動し、`aria-selected` が追従 |
| A11Y-03 | キーボード引用 | PASS | 引用チップを focus し、Enter/Space のキーボードイベントで `aria-pressed=true` |
| UI-01 | モバイル 390px | PASS | 左右のドロワーが `role=dialog` / `aria-expanded=true` で開閉。Esc で閉じる |
| DOC-01 | README | PASS | セットアップ、env、DB、seed、check、build、実験、デモ、既知の制約、データ削除を記載 |

## 再現コマンド（開発者向け）

```bash
# 1. DB / アプリ
docker compose up -d
npm run db:migrate
npm run db:seed:workspace
npm run db:reindex:workspace
npm run dev

# 2. 受入
npm run check
npm run build
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/v1/health

# 3. 研究パスコードの確認（任意）
PORT=3001 RESEARCH_PASSCODE=e2e-pass npm run start
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3001/research"
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3001/research?passcode=e2e-pass"
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3001/api/workspace/research/export?type=events"
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3001/api/workspace/research/export?type=events&passcode=e2e-pass"
```

## 手動確認の観点（残り）

- 実 DeepSeek API でのレイテンシ・引用の妥当性は、キーを設定して 1 回確認する。
- 6 分タイマーの実時間満了は、実験前に 1 回（`started_at` を過去にした検証 DB で可）確認する。
- タスク分解チケットは `ws_tickets` に保存される。保存済みチケットのリロード復元を確認済み。
- 実験条件 A〜D の被験者内比較は、P01 の完了データと `/research` の CSV で確認済み。P01〜P04 は `is_pilot=true` の予備として保持し、P05 を正式被験者として実施済み。次の正式被験者は P06。

## スクリーンショット

`docs/screenshots/` に以下を保存しています。

- `01-workspace.png`
- `02-library.png`
- `03-artifacts.png`
- `04-experiment.png`
- `05-research.png`
