import 'server-only';
import type { QueryResultRow } from 'pg';
import { query, withTransaction } from '@/lib/db';
import type { TaskTicket } from './task-breakdown';

export type WorkspaceTicket = TaskTicket & {
  id: string;
  projectId: string;
  sourceMessageId: string | null;
  ordinal: number;
  createdAt: string;
};

type TicketRow = QueryResultRow & {
  id: string;
  project_id: string;
  source_message_id: string | null;
  ordinal: number;
  title: string;
  purpose: string;
  tasks: unknown;
  done_when: unknown;
  priority: 'high' | 'medium' | 'low';
  estimate_hours: string | number;
  created_at: Date | string;
};

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toTicket(row: TicketRow): WorkspaceTicket {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceMessageId: row.source_message_id,
    ordinal: row.ordinal,
    title: row.title,
    purpose: row.purpose,
    tasks: toStringArray(row.tasks),
    done_when: toStringArray(row.done_when),
    priority: row.priority,
    estimate_hours: Number(row.estimate_hours),
    createdAt: toIso(row.created_at),
  };
}

export async function listTickets(
  projectId: string,
): Promise<WorkspaceTicket[]> {
  const result = await query<TicketRow>(
    `SELECT id, project_id, source_message_id, ordinal, title, purpose,
            tasks, done_when, priority, estimate_hours, created_at
       FROM ws_tickets
      WHERE project_id = $1
      ORDER BY ordinal, id`,
    [projectId],
  );
  return result.rows.map(toTicket);
}

/**
 * 1 回のタスク分解結果で、プロジェクト内のチケットを置き換える。
 * 複数回答のチケットを同時に残す要件はないため、保存単位は最新の 1 セット。
 */
export async function replaceTickets(
  projectId: string,
  sourceMessageId: string | null,
  tickets: readonly TaskTicket[],
): Promise<WorkspaceTicket[]> {
  await withTransaction(async (client) => {
    await client.query(`DELETE FROM ws_tickets WHERE project_id = $1`, [
      projectId,
    ]);
    for (const [index, ticket] of tickets.entries()) {
      await client.query(
        `INSERT INTO ws_tickets
           (project_id, source_message_id, ordinal, title, purpose,
            tasks, done_when, priority, estimate_hours)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)`,
        [
          projectId,
          sourceMessageId,
          index + 1,
          ticket.title,
          ticket.purpose,
          JSON.stringify(ticket.tasks),
          JSON.stringify(ticket.done_when),
          ticket.priority,
          ticket.estimate_hours,
        ],
      );
    }
  });
  return listTickets(projectId);
}
