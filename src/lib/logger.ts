// src/lib/logger.ts
// 操作ログ・対話ログの記録とCSV出力(外部ライブラリ不要)
// ブラウザ専用。画面側では 'use client' のコンポーネントから呼ぶこと。

const LOGS_KEY = 'experiment_logs_v1';
const SESSION_KEY = 'experiment_session_id_v1';

export const EVENT = {
  SESSION_START: 'session_start',
  STEP_ENTER: 'step_enter',
  STEP_EXIT: 'step_exit',
  QUESTION: 'question',
  SESSION_END: 'session_end',
} as const;

export type EventType = (typeof EVENT)[keyof typeof EVENT];

export type LogRow = {
  log_id: number;
  session_id: string;
  occurred_at: string;
  event_type: EventType;
  step: string;
  specialist: string;
  prompt_length: number | '';
};

export type DurationRow = {
  session_id: string;
  step: string;
  seconds: number;
  excluded: 'yes' | 'no';
};

export const COLUMNS: (keyof LogRow)[] = [
  'log_id',
  'session_id',
  'occurred_at',
  'event_type',
  'step',
  'specialist',
  'prompt_length',
];

const isBrowser = () => typeof window !== 'undefined';
const pad = (n: number) => String(n).padStart(2, '0');

// 例: 2026-11-20T10:15:30+09:00(タイムゾーン付き)
function nowIso(): string {
  const d = new Date();
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

// 氏名などは使わず、ランダムな匿名IDにする
function newSessionId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return 's_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function readLogs(): LogRow[] {
  if (!isBrowser()) return [];
  try {
    return JSON.parse(localStorage.getItem(LOGS_KEY) || '[]') as LogRow[];
  } catch {
    return [];
  }
}

function writeLogs(logs: LogRow[]): void {
  try {
    localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
  } catch (e) {
    console.warn('ログの保存に失敗しました', e);
  }
}

function ensureSessionId(): { id: string; created: boolean } {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = newSessionId();
      localStorage.setItem(SESSION_KEY, id);
      return { id, created: true };
    }
    return { id, created: false };
  } catch {
    return { id: 's_unknown', created: false };
  }
}

type RecordOptions = {
  step?: string;
  specialist?: string;
  promptLength?: number | '';
};

// ログ1件を記録する。失敗しても、画面の操作は止めない。
function record(eventType: EventType, options: RecordOptions = {}): void {
  if (!isBrowser()) return;
  const { step = '', specialist = '', promptLength = '' } = options;
  try {
    const logs = readLogs();
    const { id: sessionId, created } = ensureSessionId();
    let lastId = logs.length ? logs[logs.length - 1].log_id : 0;

    // セッション開始前に工程操作などが来た場合は、session_start を先に自動記録する
    if (created) {
      logs.push({
        log_id: ++lastId,
        session_id: sessionId,
        occurred_at: nowIso(),
        event_type: EVENT.SESSION_START,
        step: '',
        specialist: '',
        prompt_length: '',
      });
    }

    logs.push({
      log_id: ++lastId,
      session_id: sessionId,
      occurred_at: nowIso(),
      event_type: eventType,
      step,
      specialist,
      prompt_length: promptLength,
    });
    writeLogs(logs);
  } catch (e) {
    console.warn('ログの記録に失敗しました', e);
  }
}

// ---- 画面側から呼ぶ関数 ----

export function startSession(): void {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(SESSION_KEY, newSessionId());
  } catch {}
  record(EVENT.SESSION_START);
}

export function enterStep(step: string): void {
  record(EVENT.STEP_ENTER, { step });
}

export function exitStep(step: string): void {
  record(EVENT.STEP_EXIT, { step });
}

// 質問の本文は保存しない。文字数だけを記録する。
export function logQuestion(step: string, specialist: string, promptText = ''): void {
  record(EVENT.QUESTION, {
    step,
    specialist,
    promptLength: String(promptText).length,
  });
}

export function endSession(): void {
  if (!isBrowser()) return;
  let hasSession = false;
  try {
    hasSession = Boolean(localStorage.getItem(SESSION_KEY));
  } catch {
    return;
  }
  if (!hasSession) return;
  record(EVENT.SESSION_END);
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function getLogs(): LogRow[] {
  return readLogs();
}

export function clearLogs(): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(LOGS_KEY);
  } catch {}
}

// ---- CSV出力 ----

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv<T>(columns: (keyof T)[], rows: T[]): string {
  const lines = rows.map((row) => columns.map((c) => csvCell(row[c])).join(','));
  return [columns.join(','), ...lines].join('\r\n');
}

// Excelで文字化けしないよう、先頭にBOMを付ける
function download(text: string, filename: string): void {
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
    URL.revokeObjectURL(url);
}

export function exportCsv(): string {
  return toCsv<LogRow>(COLUMNS, readLogs());
}

export function downloadCsv(filename = 'experiment_logs.csv'): void {
  download(exportCsv(), filename);
}

// ---- 工程ごとの滞在時間 ----
// ・step_enter から、次の step_exit / step_enter / session_end までを滞在時間とする
//   (step_exit が残らなかった場合は、次の step_enter の時刻で補う)
// ・maxSeconds を超えたものは、excluded = 'yes' にする(席を外した場合などの除外用)
export function stepDurations(options: { maxSeconds?: number } = {}): DurationRow[] {
  const { maxSeconds = 600 } = options;
  const rows: DurationRow[] = [];
  const current = new Map<string, { step: string; start: number }>();

  const close = (sessionId: string, endMs: number) => {
    const cur = current.get(sessionId);
    if (!cur) return;
    const seconds = Math.round((endMs - cur.start) / 1000);
    rows.push({
      session_id: sessionId,
      step: cur.step,
      seconds,
      excluded: seconds > maxSeconds ? 'yes' : 'no',
    });
    current.delete(sessionId);
  };

  for (const log of readLogs()) {
    const t = Date.parse(log.occurred_at);
    if (log.event_type === EVENT.STEP_ENTER) {
      close(log.session_id, t);
      current.set(log.session_id, { step: log.step, start: t });
    } else if (log.event_type === EVENT.STEP_EXIT || log.event_type === EVENT.SESSION_END) {
      close(log.session_id, t);
    }
  }
  return rows;
}

export function downloadDurationsCsv(
  options: { maxSeconds?: number } = {},
  filename = 'step_durations.csv',
): void {
  const columns: (keyof DurationRow)[] = ['session_id', 'step', 'seconds', 'excluded'];
  download(toCsv<DurationRow>(columns, stepDurations(options)), filename);
}