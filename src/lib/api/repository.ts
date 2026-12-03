import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';
import { ApiError } from './errors';

export type PhaseStatus = 'not_started' | 'in_progress' | 'done' | 'skipped';

export type Phase = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  status: PhaseStatus;
  assignee: string | null;
  dueDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  currentPhaseId: string | null;
  nextPhaseId: string | null;
  createdAt: string;
  updatedAt: string;
  phases: Phase[];
};

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  currentPhaseId: string | null;
  createdAt: string;
  updatedAt: string;
};

type ProjectRow = QueryResultRow & {
  id: string;
  name: string;
  description: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

type ProjectListRow = ProjectRow & {
  current_phase_id: string | null;
};

type PhaseRow = QueryResultRow & {
  id: string;
  code: string;
  name: string;
  sort_order: number;
  status: PhaseStatus;
  assignee: string | null;
  due_date: string | null;
  started_at: Date | string | null;
  completed_at: Date | string | null;
};

const DEFAULT_PHASES = [
  { code: 'requirements', name: '要件定義', sortOrder: 1 },
  { code: 'design', name: '設計', sortOrder: 2 },
  { code: 'implementation', name: '実装', sortOrder: 3 },
  { code: 'test', name: 'テスト', sortOrder: 4 },
  { code: 'release', name: 'リリース', sortOrder: 5 },
] as const;

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toPhase(row: PhaseRow): Phase {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    sortOrder: row.sort_order,
    status: row.status,
    assignee: row.assignee,
    dueDate: row.due_date,
    startedAt: toIso(row.started_at),
    completedAt: toIso(row.completed_at),
  };
}

function pickCurrent(phases: Phase[]): Phase | null {
  return (
    phases.find((p) => p.status === 'in_progress') ??
    phases.find((p) => p.status === 'not_started') ??
    phases[phases.length - 1] ??
    null
  );
}

function pickNext(phases: Phase[], current: Phase | null): Phase | null {
  if (phases.length === 0) return null;
  if (!current) return phases[0];
  const index = phases.findIndex((p) => p.id === current.id);
  return index >= 0 ? phases[index + 1] ?? null : phases[0];
}

function toProject(row: ProjectRow, phases: Phase[]): Project {
  const current = pickCurrent(phases);
  const next = pickNext(phases, current);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    currentPhaseId: current?.id ?? null,
    nextPhaseId: next?.id ?? null,
    createdAt: toIso(row.created_at) as string,
    updatedAt: toIso(row.updated_at) as string,
    phases,
  };
}

async function getPhaseRows(projectId: string): Promise<PhaseRow[]> {
  const result = await query<PhaseRow>(
    `SELECT id, code, name, sort_order, status, assignee, due_date,
            started_at, completed_at
       FROM project_phases
      WHERE project_id = $1
      ORDER BY sort_order, id`,
    [projectId],
  );
  return result.rows;
}

export async function listProjects(
  userId: string,
  options: { limit?: number; before?: string } = {},
): Promise<{ items: ProjectSummary[]; nextCursor: string | null }> {
  const limit = options.limit ?? 30;
  const params: unknown[] = [userId, limit + 1];
  let where = 'p.user_id = $1 AND p.deleted_at IS NULL';
  if (options.before) {
    where += ' AND p.updated_at < $3';
    params.push(options.before);
  }

  const result = await query<ProjectListRow>(
    `SELECT p.id, p.name, p.description, p.created_at, p.updated_at,
            COALESCE(
              (SELECT ph.id FROM project_phases ph
                WHERE ph.project_id = p.id AND ph.status = 'in_progress'
                ORDER BY ph.sort_order LIMIT 1),
              (SELECT ph.id FROM project_phases ph
                WHERE ph.project_id = p.id AND ph.status = 'not_started'
                ORDER BY ph.sort_order LIMIT 1),
              (SELECT ph.id FROM project_phases ph
                WHERE ph.project_id = p.id
                ORDER BY ph.sort_order DESC LIMIT 1)
            ) AS current_phase_id
       FROM projects p
      WHERE ${where}
      ORDER BY p.updated_at DESC
      LIMIT $2`,
    params,
  );

  const rows = result.rows.slice(0, limit);
  const items = rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    currentPhaseId: row.current_phase_id,
    createdAt: toIso(row.created_at) as string,
    updatedAt: toIso(row.updated_at) as string,
  }));
  const nextCursor =
    result.rows.length > limit && items.length > 0
      ? items[items.length - 1].updatedAt
      : null;

  return { items, nextCursor };
}

export async function getProject(
  userId: string,
  projectId: string,
): Promise<Project> {
  const result = await query<ProjectRow>(
    `SELECT id, name, description, created_at, updated_at
       FROM projects
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [projectId, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError('NOT_FOUND', 'プロジェクトが見つかりません', 404);
  }
  const phases = (await getPhaseRows(projectId)).map(toPhase);
  return toProject(row, phases);
}

export async function createProject(
  userId: string,
  input: { name: string; description?: string },
): Promise<Project> {
  return withTransaction(async (client) => {
    const projectResult = await client.query<ProjectRow>(
      `INSERT INTO projects (user_id, name, description)
       VALUES ($1, $2, $3)
       RETURNING id, name, description, created_at, updated_at`,
      [userId, input.name, input.description ?? null],
    );
    const project = projectResult.rows[0];

    const phases: Phase[] = [];
    for (const phase of DEFAULT_PHASES) {
      const phaseResult = await client.query<PhaseRow>(
        `INSERT INTO project_phases (project_id, code, name, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id, code, name, sort_order, status, assignee, due_date,
                   started_at, completed_at`,
        [project.id, phase.code, phase.name, phase.sortOrder],
      );
      phases.push(toPhase(phaseResult.rows[0]));
    }

    return toProject(project, phases);
  });
}

export async function updateProject(
  userId: string,
  projectId: string,
  input: { name?: string; description?: string },
): Promise<Project> {
  const existing = await getProject(userId, projectId);
  const name = input.name ?? existing.name;
  const description =
    input.description !== undefined ? input.description : existing.description;

  await query(
    `UPDATE projects
        SET name = $1, description = $2
      WHERE id = $3 AND user_id = $4 AND deleted_at IS NULL`,
    [name, description, projectId, userId],
  );
  return getProject(userId, projectId);
}

export async function softDeleteProject(
  userId: string,
  projectId: string,
): Promise<void> {
  const result = await query(
    `UPDATE projects
        SET deleted_at = now()
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [projectId, userId],
  );
  if (result.rowCount === 0) {
    throw new ApiError('NOT_FOUND', 'プロジェクトが見つかりません', 404);
  }
}

export async function listPhases(
  userId: string,
  projectId: string,
): Promise<Pick<Project, 'phases' | 'currentPhaseId' | 'nextPhaseId'>> {
  const project = await getProject(userId, projectId);
  return {
    phases: project.phases,
    currentPhaseId: project.currentPhaseId,
    nextPhaseId: project.nextPhaseId,
  };
}

const ALLOWED_TRANSITIONS: Record<PhaseStatus, PhaseStatus[]> = {
  not_started: ['in_progress', 'skipped'],
  in_progress: ['done'],
  done: ['in_progress'],
  skipped: ['in_progress', 'not_started'],
};

export async function updatePhase(
  userId: string,
  projectId: string,
  phaseId: string,
  input: {
    status?: PhaseStatus;
    assignee?: string;
    dueDate?: string;
  },
): Promise<{
  phase: Phase;
  currentPhaseId: string | null;
  nextPhaseId: string | null;
}> {
  const project = await getProject(userId, projectId);
  const phase = project.phases.find((p) => p.id === phaseId);
  if (!phase) {
    throw new ApiError('NOT_FOUND', '工程が見つかりません', 404);
  }

  const status = input.status ?? phase.status;
  if (status !== phase.status && !ALLOWED_TRANSITIONS[phase.status].includes(status)) {
    throw new ApiError(
      'UNPROCESSABLE_ENTITY',
      `${phase.status} から ${status} へは変更できません`,
      422,
    );
  }

  if (status === 'in_progress') {
    const others = await query<{ id: string }>(
      `SELECT id FROM project_phases
        WHERE project_id = $1 AND status = 'in_progress' AND id <> $2`,
      [projectId, phaseId],
    );
    if (others.rows.length > 0) {
      throw new ApiError(
        'CONFLICT',
        '同時に進行中にできる工程は1つだけです',
        409,
      );
    }
  }

  const assignee =
    input.assignee !== undefined ? input.assignee || null : phase.assignee;
  const dueDate = input.dueDate !== undefined ? input.dueDate : phase.dueDate;

  try {
    await query(
      `UPDATE project_phases
          SET status = $1,
              assignee = $2,
              due_date = $3,
              started_at = CASE
                WHEN $1 = 'in_progress' AND started_at IS NULL THEN now()
                ELSE started_at
              END,
              completed_at = CASE
                WHEN $1 = 'done' THEN now()
                WHEN $1 <> 'done' THEN NULL
                ELSE completed_at
              END
        WHERE id = $4 AND project_id = $5`,
      [status, assignee, dueDate, phaseId, projectId],
    );
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw new ApiError(
        'CONFLICT',
        '同時に進行中にできる工程は1つだけです',
        409,
      );
    }
    throw error;
  }

  const updatedProject = await getProject(userId, projectId);
  const updatedPhase = updatedProject.phases.find((p) => p.id === phaseId);
  if (!updatedPhase) {
    throw new ApiError('NOT_FOUND', '工程が見つかりません', 404);
  }
  return {
    phase: updatedPhase,
    currentPhaseId: updatedProject.currentPhaseId,
    nextPhaseId: updatedProject.nextPhaseId,
  };
}
