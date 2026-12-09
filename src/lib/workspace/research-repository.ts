import 'server-only';
import type { QueryResultRow } from 'pg';
import { query } from '@/lib/db';
import type { ExperimentCondition } from './experiment-conditions';
import type {
  EventCsvRow,
  SummaryCsvRow,
} from './research-csv';

export type RubricScores = {
  accuracy: number;
  evidence: number;
  comprehensiveness: number;
  consistency: number;
  note: string;
};

export type ResearchEvaluation = RubricScores & {
  rater: 'R1' | 'R2';
  total: number;
};

export type ResearchSession = {
  sessionId: string;
  participantId: string;
  participantCode: string;
  position: number;
  condition: ExperimentCondition;
  taskNo: number;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSec: number | null;
  questions: number;
  citations: number;
  coverage: number | null;
  sus: number | null;
  evaluations: Partial<Record<'R1' | 'R2', ResearchEvaluation>>;
  rubricTotal: number | null;
  pilot: boolean;
  excluded: 'yes' | 'no';
};

export type ResearchConditionStat = {
  condition: ExperimentCondition;
  n: number;
  completed: number;
  avgSeconds: number | null;
  questions: number;
  citations: number;
  coverage: number | null;
  rubric: number | null;
};

export type ResearchData = {
  kpi: {
    participants: number;
    completedSessions: number;
    avgDurationSec: number | null;
    susAvg: number | null;
  };
  conditions: ResearchConditionStat[];
  sessions: ResearchSession[];
};

type SessionRow = QueryResultRow & {
  session_id: string;
  participant_id: string;
  participant_code: string;
  position: number;
  condition: ExperimentCondition;
  task_no: number;
  status: string;
  started_at: Date | string | null;
  ended_at: Date | string | null;
  is_pilot: boolean;
};

type AggregateRow = QueryResultRow & {
  session_id: string;
  questions: number;
  citations: number;
  coverage: string | number | null;
};

type SusRow = QueryResultRow & {
  participant_id: string;
  score: string | number;
};

type EvaluationRow = QueryResultRow & {
  participant_id: string;
  condition: ExperimentCondition;
  rater: 'R1' | 'R2';
  accuracy: number;
  evidence: number;
  comprehensiveness: number;
  consistency: number;
  note: string;
};

type EventRow = QueryResultRow & {
  participant_code: string;
  condition: ExperimentCondition;
  task_no: number;
  event_uid: string;
  type: string;
  step: string;
  occurred_at: Date | string;
  client_ts: Date | string | null;
  prompt_length: string | null;
  expert_id: string | null;
  mode: string | null;
  latency_ms: string | null;
  citation_count: string | null;
  coverage: string | null;
  tokens_in: string | null;
  tokens_out: string | null;
  score: string | null;
};

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function numberOrNull(value: string | number | null): number | null {
  if (value === null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round(value: number | null, digits = 1): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function rubricTotal(evaluation: RubricScores): number {
  return (
    ((evaluation.accuracy +
      evaluation.evidence +
      evaluation.comprehensiveness +
      evaluation.consistency) /
      16) *
    100
  );
}

export async function getResearchData(): Promise<ResearchData> {
  const [sessionResult, aggregateResult, susResult, evaluationResult] =
    await Promise.all([
      query<SessionRow>(
        `SELECT s.id AS session_id, p.id AS participant_id,
                p.code AS participant_code, s.position, s.condition,
                s.task_no, s.status, s.started_at, s.ended_at,
                p.is_pilot
           FROM ws_experiment_sessions s
           JOIN ws_participants p ON p.id = s.participant_id
          ORDER BY p.code, s.position`,
      ),
      query<AggregateRow>(
        `SELECT session_id,
                count(*) FILTER (WHERE type = 'question_submitted')::int AS questions,
                COALESCE(sum(
                  CASE WHEN type = 'answer_completed'
                       THEN NULLIF(payload->>'citationCount', '')::int
                       ELSE 0 END
                ), 0)::int AS citations,
                avg(
                  CASE WHEN type = 'answer_completed'
                       THEN NULLIF(payload->>'coverage', '')::numeric
                       ELSE NULL END
                ) AS coverage
           FROM ws_experiment_events
          GROUP BY session_id`,
      ),
      query<SusRow>(
        `SELECT participant_id, score FROM ws_sus_responses`,
      ),
      query<EvaluationRow>(
        `SELECT participant_id, condition, rater, accuracy, evidence,
                comprehensiveness, consistency, note
           FROM ws_evaluations`,
      ),
    ]);

  const aggregateBySession = new Map(
    aggregateResult.rows.map((row) => [row.session_id, row]),
  );
  const susByParticipant = new Map(
    susResult.rows.map((row) => [row.participant_id, Number(row.score)]),
  );
  const evaluationByKey = new Map(
    evaluationResult.rows.map((row) => [
      `${row.participant_id}:${row.condition}:${row.rater}`,
      row,
    ]),
  );

  const sessions: ResearchSession[] = sessionResult.rows.map((row) => {
    const aggregate = aggregateBySession.get(row.session_id);
    const startedAt = toIsoOrNull(row.started_at);
    const endedAt = toIsoOrNull(row.ended_at);
    const durationSec =
      startedAt && endedAt
        ? Math.max(
            0,
            Math.round(
              (new Date(endedAt).getTime() - new Date(startedAt).getTime()) /
                1000,
            ),
          )
        : null;
    const evaluations: ResearchSession['evaluations'] = {};
    for (const rater of ['R1', 'R2'] as const) {
      const evaluation = evaluationByKey.get(
        `${row.participant_id}:${row.condition}:${rater}`,
      );
      if (evaluation) {
        evaluations[rater] = {
          rater,
          accuracy: evaluation.accuracy,
          evidence: evaluation.evidence,
          comprehensiveness: evaluation.comprehensiveness,
          consistency: evaluation.consistency,
          note: evaluation.note,
          total: rubricTotal(evaluation),
        };
      }
    }
    const totals = Object.values(evaluations).map(
      (evaluation) => evaluation.total,
    );
    const questions = aggregate?.questions ?? 0;
    return {
      sessionId: row.session_id,
      participantId: row.participant_id,
      participantCode: row.participant_code,
      position: row.position,
      condition: row.condition,
      taskNo: row.task_no,
      status: row.status,
      startedAt,
      endedAt,
      durationSec,
      questions,
      citations: aggregate?.citations ?? 0,
      coverage: round(numberOrNull(aggregate?.coverage ?? null), 2),
      sus: round(susByParticipant.get(row.participant_id) ?? null, 1),
      evaluations,
      rubricTotal: round(average(totals), 1),
      pilot: row.is_pilot,
      excluded:
        row.is_pilot ||
        row.status !== 'completed' ||
        (durationSec !== null && durationSec > 600) ||
        questions === 0
          ? 'yes'
          : 'no',
    };
  });

  const formalSessions = sessions.filter((session) => !session.pilot);
  const formalParticipantIds = new Set(
    formalSessions.map((session) => session.participantId),
  );

  const conditions = (['A', 'B', 'C', 'D'] as const).map((condition) => {
    const list = formalSessions.filter(
      (session) => session.condition === condition,
    );
    const valid = list.filter((session) => session.excluded === 'no');
    return {
      condition,
      n: valid.length,
      completed: list.filter((session) => session.status === 'completed').length,
      avgSeconds: round(
        average(
          valid
            .map((session) => session.durationSec)
            .filter((value): value is number => value !== null),
        ),
        1,
      ),
      questions:
        round(average(valid.map((session) => session.questions)), 1) ?? 0,
      citations:
        round(average(valid.map((session) => session.citations)), 1) ?? 0,
      coverage: round(
        average(
          valid
            .map((session) => session.coverage)
            .filter((value): value is number => value !== null),
        ),
        2,
      ),
      rubric: round(
        average(
          valid
            .map((session) => session.rubricTotal)
            .filter((value): value is number => value !== null),
        ),
        1,
      ),
    };
  });

  const validSessions = sessions.filter((session) => session.excluded === 'no');
  return {
    kpi: {
      participants: formalParticipantIds.size,
      completedSessions: formalSessions.filter(
        (session) => session.status === 'completed',
      ).length,
      avgDurationSec: round(
        average(
          validSessions
            .map((session) => session.durationSec)
            .filter((value): value is number => value !== null),
        ),
        1,
      ),
      susAvg: round(
        average(
          [...susByParticipant.entries()]
            .filter(([participantId]) => formalParticipantIds.has(participantId))
            .map(([, score]) => score),
        ),
        1,
      ),
    },
    conditions,
    sessions,
  };
}

export async function getResearchEventRows(): Promise<EventCsvRow[]> {
  const result = await query<EventRow>(
    `SELECT p.code AS participant_code, s.condition, s.task_no,
            e.event_uid, e.type, e.step, e.occurred_at, e.client_ts,
            e.payload->>'promptLength' AS prompt_length,
            e.payload->>'expertId' AS expert_id,
            e.payload->>'mode' AS mode,
            e.payload->>'latencyMs' AS latency_ms,
            e.payload->>'citationCount' AS citation_count,
            e.payload->>'coverage' AS coverage,
            e.payload->>'tokensIn' AS tokens_in,
            e.payload->>'tokensOut' AS tokens_out,
            e.payload->>'score' AS score
       FROM ws_experiment_events e
       JOIN ws_experiment_sessions s ON s.id = e.session_id
       JOIN ws_participants p ON p.id = s.participant_id
      WHERE p.is_pilot = false
      ORDER BY p.code, s.position, e.occurred_at, e.id`,
  );
  return result.rows.map((row) => ({
    participant_code: row.participant_code,
    condition: row.condition,
    task_no: row.task_no,
    event_uid: row.event_uid,
    event_type: row.type,
    step: row.step,
    occurred_at: toIso(row.occurred_at),
    client_ts: toIsoOrNull(row.client_ts),
    prompt_length: numberOrNull(row.prompt_length),
    expert_id: row.expert_id,
    mode: row.mode,
    latency_ms: numberOrNull(row.latency_ms),
    citation_count: numberOrNull(row.citation_count),
    coverage: numberOrNull(row.coverage),
    tokens_in: numberOrNull(row.tokens_in),
    tokens_out: numberOrNull(row.tokens_out),
    score: numberOrNull(row.score),
  }));
}

export async function getResearchSummaryRows(): Promise<SummaryCsvRow[]> {
  const data = await getResearchData();
  return data.sessions.map((session) => ({
    participant_code: session.participantCode,
    position: session.position,
    condition: session.condition,
    task_no: session.taskNo,
    status: session.status,
    started_at: session.startedAt,
    ended_at: session.endedAt,
    duration_sec: session.durationSec,
    questions: session.questions,
    citations: session.citations,
    coverage: session.coverage,
    rubric_total: session.rubricTotal,
    sus: session.sus,
    excluded: session.excluded,
  }));
}

export async function saveEvaluation(input: {
  participantId: string;
  condition: ExperimentCondition;
  rater: 'R1' | 'R2';
  accuracy: number;
  evidence: number;
  comprehensiveness: number;
  consistency: number;
  note: string;
}): Promise<void> {
  await query(
    `INSERT INTO ws_evaluations
       (participant_id, condition, rater, accuracy, evidence,
        comprehensiveness, consistency, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (participant_id, condition, rater) DO UPDATE
       SET accuracy = EXCLUDED.accuracy,
           evidence = EXCLUDED.evidence,
           comprehensiveness = EXCLUDED.comprehensiveness,
           consistency = EXCLUDED.consistency,
           note = EXCLUDED.note`,
    [
      input.participantId,
      input.condition,
      input.rater,
      input.accuracy,
      input.evidence,
      input.comprehensiveness,
      input.consistency,
      input.note,
    ],
  );
}

