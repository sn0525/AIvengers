'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import {
  clearLogs,
  downloadCsv,
  downloadDurationsCsv,
  endSession,
  logQuestion,
  startSession,
  type LogRow,
} from '@/lib/logger';
import { useStepLog } from '@/lib/useStepLog';

// ログは localStorage にある(React の外にある値)ので、useSyncExternalStore で読む。
// LOGS_KEY は logger.ts の LOGS_KEY と同じ値にすること。
const LOGS_KEY = 'experiment_logs_v1';
const LOGS_CHANGED = 'experiment-logs-changed';

function subscribeLogs(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(LOGS_CHANGED, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(LOGS_CHANGED, callback);
  };
}

function getLogsSnapshot(): string {
  try {
    return localStorage.getItem(LOGS_KEY) ?? '[]';
  } catch {
    return '[]';
  }
}

// サーバー側(事前生成)では、ログは空として扱う。
function getLogsServerSnapshot(): string {
  return '[]';
}

// ログを書き換えたあとに呼ぶと、画面の表が更新される。
function refresh() {
  window.dispatchEvent(new Event(LOGS_CHANGED));
}

function StepPanel({ step }: { step: string }) {
  useStepLog(step);
  return <p>{step} を表示中（useStepLog が step_enter / step_exit を記録）</p>;
}

export default function ExperimentPage() {
  const logsJson = useSyncExternalStore(subscribeLogs, getLogsSnapshot, getLogsServerSnapshot);
  const logs = useMemo<LogRow[]>(() => {
    try {
      return JSON.parse(logsJson) as LogRow[];
    } catch {
      return [];
    }
  }, [logsJson]);

  const [step, setStep] = useState('step1');
  const [showStep, setShowStep] = useState(false);
  const [maxSeconds, setMaxSeconds] = useState(600);
  // 「工程画面を開いたまま終了」を受け付けたことの印(再描画は不要なので ref にする)
  const endRequested = useRef(false);

  // 工程画面を開いたまま終了した場合は、先に step_exit を記録してから session_end にする。
  // 工程画面が閉じる(StepPanel が外れる)と、useStepLog が step_exit を記録する。
  // そのあとにこの処理が走るので、step_exit → session_end の順になる。
  useEffect(() => {
    if (!endRequested.current || showStep) return;
    endRequested.current = false;
    endSession();
    refresh();
  }, [showStep]);

  const run = (fn: () => void) => {
    fn();
    refresh();
  };

  const handleStartSession = () => {
    endRequested.current = false;
    run(startSession);
  };

  const handleEndSession = () => {
    if (endRequested.current) return;
    if (showStep) {
      endRequested.current = true;
      setShowStep(false);
      return;
    }
    endSession();
    refresh();
  };

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24, fontFamily: 'sans-serif' }}>
      <h1>操作ログ 動作確認</h1>
      <p>
        このページは #1827 のログ機能を手動確認するためのテスト用ページです。本番UIではありません。
      </p>

      <section style={{ border: '1px solid #ddd', padding: 16, marginBottom: 16 }}>
        <h2>1. セッション</h2>
        <button onClick={handleStartSession} disabled={showStep}>
          セッション開始
        </button>{' '}
        <button onClick={handleEndSession}>セッション終了</button>{' '}
        <button onClick={() => run(clearLogs)}>ログをクリア</button>{' '}
        <button onClick={refresh}>ログを更新</button>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 16, marginBottom: 16 }}>
        <h2>2. 工程（useStepLog）</h2>
        <label>
          工程名:{' '}
          <input value={step} onChange={(e) => setStep(e.target.value)} />
        </label>{' '}
        <button onClick={() => setShowStep((v) => !v)}>
          {showStep ? '工程画面を閉じる' : '工程画面を表示する'}
        </button>
        {showStep && <StepPanel step={step} />}
        <p style={{ fontSize: 12, color: '#666' }}>
          表示・非表示の後に「ログを更新」を押すと、step_enter / step_exit を確認できます。
        </p>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 16, marginBottom: 16 }}>
        <h2>3. 質問ログ</h2>
        <button onClick={() => run(() => logQuestion(step, 'engineer', 'テスト質問です'))}>
          質問を記録（本文は保存されない）
        </button>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 16, marginBottom: 16 }}>
        <h2>4. CSV出力</h2>
        <button onClick={() => downloadCsv()}>ログCSVをダウンロード</button>{' '}
        <label>
          滞在時間の上限（秒）:{' '}
          <input
            type="number"
            min={0}
            value={maxSeconds}
            onChange={(e) => setMaxSeconds(Number(e.target.value))}
            style={{ width: 100 }}
          />
        </label>{' '}
        <button onClick={() => downloadDurationsCsv({ maxSeconds })}>
          滞在時間CSVをダウンロード
        </button>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 16 }}>
        <h2>5. 記録されたログ（直近10件）</h2>
        <p>件数: {logs.length}</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr>
              <th style={cell}>log_id</th>
              <th style={cell}>session_id</th>
              <th style={cell}>occurred_at</th>
              <th style={cell}>event_type</th>
              <th style={cell}>step</th>
              <th style={cell}>specialist</th>
              <th style={cell}>prompt_length</th>
            </tr>
          </thead>
          <tbody>
            {logs
              .slice(-10)
              .reverse()
              .map((log) => (
                <tr key={log.log_id}>
                  <td style={cell}>{log.log_id}</td>
                  <td style={cell}>{log.session_id}</td>
                  <td style={cell}>{log.occurred_at}</td>
                  <td style={cell}>{log.event_type}</td>
                  <td style={cell}>{log.step}</td>
                  <td style={cell}>{log.specialist}</td>
                  <td style={cell}>{log.prompt_length}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

const cell: CSSProperties = {
  border: '1px solid #ddd',
  padding: '4px 6px',
  textAlign: 'left',
};