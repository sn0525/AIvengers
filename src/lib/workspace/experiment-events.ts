export const EXPERIMENT_EVENT_TYPES = [
  'consent_given',
  'session_start',
  'instruction_viewed',
  'task_start',
  'question_submitted',
  'answer_started',
  'answer_completed',
  'citation_opened',
  'expert_switched',
  'artifact_saved',
  'task_end',
  'sus_started',
  'sus_submitted',
  'session_end',
  'session_aborted',
  'heartbeat',
] as const;

export type ExperimentEventType = (typeof EXPERIMENT_EVENT_TYPES)[number];

export type ExperimentEventPayload = Record<
  string,
  string | number | boolean
>;

export const EVENT_PAYLOAD_KEYS: Record<
  ExperimentEventType,
  readonly string[]
> = {
  consent_given: ['consentVersion'],
  session_start: ['condition', 'taskNo'],
  instruction_viewed: ['seconds'],
  task_start: ['condition', 'taskNo', 'position'],
  question_submitted: [
    'promptLength',
    'expertId',
    'mode',
    'useRag',
    'useMulti',
  ],
  answer_started: ['runId'],
  answer_completed: [
    'runId',
    'latencyMs',
    'citationCount',
    'coverage',
    'tokensIn',
    'tokensOut',
    'expertId',
  ],
  citation_opened: ['marker'],
  expert_switched: ['from', 'to'],
  artifact_saved: ['artifactId'],
  task_end: ['condition', 'taskNo', 'position', 'reason'],
  sus_started: [],
  sus_submitted: ['score'],
  session_end: ['totalSeconds'],
  session_aborted: ['atStep'],
  heartbeat: ['visible'],
};

export function isExperimentEventType(
  value: unknown,
): value is ExperimentEventType {
  return (
    typeof value === 'string' &&
    (EXPERIMENT_EVENT_TYPES as readonly string[]).includes(value)
  );
}

export function sanitizeEventPayload(
  type: ExperimentEventType,
  payload: unknown,
): ExperimentEventPayload {
  if (typeof payload !== 'object' || payload === null) return {};
  const allowed = new Set(EVENT_PAYLOAD_KEYS[type]);
  const sanitized: ExperimentEventPayload = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!allowed.has(key)) continue;
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
