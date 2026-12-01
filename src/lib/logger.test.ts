import { beforeEach, describe, expect, it } from 'vitest';
import {
  EVENT,
  clearLogs,
  endSession,
  enterStep,
  exitStep,
  exportCsv,
  getLogs,
  logQuestion,
  startSession,
  stepDurations,
} from './logger';

const LOGS_KEY = 'experiment_logs_v1';
const SESSION_KEY = 'experiment_session_id_v1';

beforeEach(() => {
  localStorage.clear();
});

describe('logger', () => {
  it('startSession creates an anonymous session and session_start', () => {
    startSession();
    const logs = getLogs();

    expect(logs).toHaveLength(1);
    expect(logs[0].event_type).toBe(EVENT.SESSION_START);
    expect(logs[0].session_id).toMatch(/^s_[0-9a-f]{8}$/);
    expect(localStorage.getItem(SESSION_KEY)).toBe(logs[0].session_id);
  });

  it('records step_enter/step_exit and question length', () => {
    startSession();
    enterStep('step1');
    logQuestion('step1', 'engineer', 'あいうえお');
    exitStep('step1');

    const logs = getLogs();

    expect(logs.map((log) => log.event_type)).toEqual([
      EVENT.SESSION_START,
      EVENT.STEP_ENTER,
      EVENT.QUESTION,
      EVENT.STEP_EXIT,
    ]);
    expect(logs[2].prompt_length).toBe(5);
    expect(logs[2].specialist).toBe('engineer');
  });

  it('endSession records session_end and removes the session id', () => {
    startSession();
    endSession();

    const logs = getLogs();
    expect(logs[logs.length - 1].event_type).toBe(EVENT.SESSION_END);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('records session_start automatically when an event arrives before startSession', () => {
    enterStep('step1');

    const logs = getLogs();

    expect(logs.map((log) => log.event_type)).toEqual([
      EVENT.SESSION_START,
      EVENT.STEP_ENTER,
    ]);
    expect(logs[0].session_id).toMatch(/^s_[0-9a-f]{8}$/);
    expect(logs[0].session_id).toBe(logs[1].session_id);
  });

  it('does not record session_end when no session is active', () => {
    endSession();
    expect(getLogs()).toEqual([]);
  });

  it('does not create a new session on repeated endSession', () => {
    startSession();
    endSession();
    endSession();

    expect(getLogs().map((log) => log.event_type)).toEqual([
      EVENT.SESSION_START,
      EVENT.SESSION_END,
    ]);
  });

  it('clearLogs empties the log storage', () => {
    startSession();
    clearLogs();
    expect(getLogs()).toEqual([]);
  });
});

describe('exportCsv', () => {
  it('outputs a header and escapes commas, quotes, and newlines', () => {
    startSession();
    enterStep('step,1');
    enterStep('step"2');
    enterStep('step\n3');

    const csv = exportCsv();

    expect(csv.split('\r\n')[0]).toBe(
      'log_id,session_id,occurred_at,event_type,step,specialist,prompt_length',
    );
    expect(csv).toContain('"step,1"');
    expect(csv).toContain('"step""2"');
    expect(csv).toContain('"step\n3"');
  });
});

describe('stepDurations', () => {
  it('computes seconds and excludes durations over maxSeconds', () => {
    localStorage.setItem(
      LOGS_KEY,
      JSON.stringify([
        {
          log_id: 1,
          session_id: 's_00000001',
          occurred_at: '2026-12-01T10:00:00+09:00',
          event_type: EVENT.STEP_ENTER,
          step: 'step1',
          specialist: '',
          prompt_length: '',
        },
        {
          log_id: 2,
          session_id: 's_00000001',
          occurred_at: '2026-12-01T10:02:00+09:00',
          event_type: EVENT.STEP_EXIT,
          step: 'step1',
          specialist: '',
          prompt_length: '',
        },
        {
          log_id: 3,
          session_id: 's_00000001',
          occurred_at: '2026-12-01T10:03:00+09:00',
          event_type: EVENT.STEP_ENTER,
          step: 'step2',
          specialist: '',
          prompt_length: '',
        },
        {
          log_id: 4,
          session_id: 's_00000001',
          occurred_at: '2026-12-01T10:20:00+09:00',
          event_type: EVENT.STEP_EXIT,
          step: 'step2',
          specialist: '',
          prompt_length: '',
        },
      ]),
    );

    const rows = stepDurations({ maxSeconds: 600 });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ step: 'step1', seconds: 120, excluded: 'no' });
    expect(rows[1]).toMatchObject({ step: 'step2', seconds: 1020, excluded: 'yes' });
  });
});
