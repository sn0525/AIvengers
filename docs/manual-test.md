# 操作ログの手動試験手順（#1827）

対象：`/experiment` ページ（動作確認用）
関連：設計書 §10、#1827

## なぜ手動が必要か

単体テスト（`npm test`）では、次の点を確認できません。

- ブラウザのダウンロード処理（`Blob` / `URL.createObjectURL` / `<a download>`）
- Excelで開いたときのBOM・日本語・改行コード
- 実際のクリック操作による `useStepLog` の `step_enter` / `step_exit`
- localStorage の実際の保存内容（DevTools）
- プライベートモードなど、localStorage が使えない環境での画面継続

このため、最後は実ブラウザで確認します。

## 準備

```bash
npm ci
npm run dev
```

ブラウザで <http://localhost:3000/experiment> を開きます。

## 試験手順

### T-01 セッション開始

1. 「セッション開始」を押す
2. 「ログを更新」を押す

期待結果：

- 件数が1件
- `event_type` が `session_start`
- `session_id` が `s_` + 16進8桁
- DevTools → Application → Local Storage に `experiment_session_id_v1` がある

### T-02 工程ログ（useStepLog）

1. 工程名を `step1` にする
2. 「工程画面を表示する」を押す
3. 「ログを更新」を押す
4. 「工程画面を閉じる」を押す
5. 「ログを更新」を押す

期待結果：

- `step_enter`（step=`step1`）が記録される
- `step_exit`（step=`step1`）が記録される
- 表示→非表示の順になっている

> セッション未開始で工程操作しても、修正後は `session_start` が自動で記録されます。

### T-03 質問ログ

1. 「質問を記録」を押す
2. 「ログを更新」を押す

期待結果：

- `event_type` が `question`
- `specialist` が `engineer`
- `prompt_length` が `7`（「テスト質問です」は7文字）
- 質問本文は保存されていない

### T-04 セッション終了

1. 「セッション終了」を押す
2. 「ログを更新」を押す

期待結果：

- `event_type` が `session_end`
- `experiment_session_id_v1` が削除されている

> 工程画面が開いている場合は、終了時に自動で閉じて `step_exit` を記録してから `session_end` になります（修正後）。

### T-05 CSV出力

1. 「ログCSVをダウンロード」を押す
2. `experiment_logs.csv` をExcelで開く

期待結果：

- 日本語が文字化けしない（BOM付きUTF-8）
- ヘッダが `log_id,session_id,occurred_at,event_type,step,specialist,prompt_length`
- 全ログが1行1件で出力される
- カンマ・ダブルクォート・改行を含む値が正しく引用される（T-07）

### T-06 滞在時間CSV

1. 上限秒を `5` にする
2. 工程画面を表示し、6秒以上待ってから閉じる
3. 「滞在時間CSVをダウンロード」を押す
4. `step_durations.csv` をExcelで開く

期待結果：

- `seconds` が実際の滞在秒数
- 5秒を超えた行が `excluded=yes`
- 5秒以内の行が `excluded=no`

### T-07 特殊文字のCSV

1. 工程名に `step,1` を入れて工程画面を表示・非表示
2. CSVをダウンロード

期待結果：

- `"step,1"` のようにダブルクォートで囲まれる

### T-08 localStorageが使えない場合

1. ブラウザのプライベートモード、またはDevToolsでStorageを無効化する
2. ページを開いて操作する

期待結果：

- 画面が止まらない
- 例外がUIに出ない
- ログは保存されない（`s_unknown` になる場合がある）

## チェックリスト

- [ ] T-01 セッション開始
- [ ] T-02 工程ログ（useStepLog）
- [ ] T-03 質問ログ（本文を保存しない）
- [ ] T-04 セッション終了
- [ ] T-05 CSV（Excelで文字化けなし）
- [ ] T-06 滞在時間CSV（excluded）
- [ ] T-07 特殊文字のCSV
- [ ] T-08 localStorage無効時

## 注意

- `/experiment` は動作確認用の一時ページです。本番の画面設計（#1779）とは別です。
- 確認後は `Ctrl + C` で開発サーバを止めてください。
- テストで作成したログは「ログをクリア」で削除できます。
