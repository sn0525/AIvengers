import { describe, expect, it } from 'vitest';
import {
  buildEventsCsv,
  buildSummaryCsv,
  csvEscape,
  csvFileName,
  EVENT_CSV_COLUMNS,
} from './research-csv';

describe('research CSV', () => {
  it('escapes commas, quotes, and newlines', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('a"b')).toBe('"a""b"');
    expect(csvEscape('a\nb')).toBe('"a\nb"');
    expect(csvEscape(null)).toBe('');
  });

  it('writes BOM and CRLF with no message content column', () => {
    const csv = buildEventsCsv([
      {
        participant_code: 'P01',
        condition: 'A',
        task_no: 1,
        event_uid: 'uid-1',
        event_type: 'question_submitted',
        step: 'task',
        occurred_at: '2026-12-03T10:00:00.000Z',
        client_ts: '2026-12-03T10:00:00.000Z',
        prompt_length: 42,
        expert_id: 'general',
        mode: 'single',
        latency_ms: null,
        citation_count: null,
        coverage: null,
        tokens_in: null,
        tokens_out: null,
        score: null,
      },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('P01,A,1');
    expect(csv).not.toContain('content');
    expect(csv.split('\r\n')[0]).toBe(`\uFEFF${EVENT_CSV_COLUMNS.join(',')}`);
  });

  it('writes summary rows and a dated filename', () => {
    const csv = buildSummaryCsv([
      {
        participant_code: 'P01',
        position: 1,
        condition: 'A',
        task_no: 1,
        status: 'completed',
        started_at: null,
        ended_at: null,
        duration_sec: 360,
        questions: 3,
        citations: 2,
        coverage: 0.5,
        rubric_total: 75,
        sus: 67.5,
        excluded: 'no',
      },
    ]);
    expect(csv).toContain('P01,1,A,1,completed');
    expect(csvFileName('events', new Date('2026-12-03T00:00:00Z'))).toBe(
      'aivengers_events_20261203.csv',
    );
  });
});
