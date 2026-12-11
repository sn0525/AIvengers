export const EVENT_CSV_COLUMNS = [
  'participant_code',
  'condition',
  'task_no',
  'event_uid',
  'event_type',
  'step',
  'occurred_at',
  'client_ts',
  'prompt_length',
  'expert_id',
  'mode',
  'latency_ms',
  'citation_count',
  'coverage',
  'tokens_in',
  'tokens_out',
  'score',
] as const;

export const SUMMARY_CSV_COLUMNS = [
  'participant_code',
  'position',
  'condition',
  'task_no',
  'status',
  'started_at',
  'ended_at',
  'duration_sec',
  'questions',
  'citations',
  'coverage',
  'rubric_total',
  'sus',
  'excluded',
] as const;

export type EventCsvRow = Record<
  (typeof EVENT_CSV_COLUMNS)[number],
  string | number | null
>;
export type SummaryCsvRow = Record<
  (typeof SUMMARY_CSV_COLUMNS)[number],
  string | number | null
>;

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function serialize(
  columns: readonly string[],
  rows: readonly Record<string, string | number | null>[],
): string {
  const lines = [
    columns.join(','),
    ...rows.map((row) =>
      columns.map((column) => csvEscape(row[column])).join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildEventsCsv(rows: readonly EventCsvRow[]): string {
  return serialize(EVENT_CSV_COLUMNS, rows);
}

export function buildSummaryCsv(rows: readonly SummaryCsvRow[]): string {
  return serialize(SUMMARY_CSV_COLUMNS, rows);
}

export function csvFileName(type: 'events' | 'summary', date = new Date()): string {
  const stamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('');
  return `aivengers_${type}_${stamp}.csv`;
}
