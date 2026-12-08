import { z } from 'zod';

export const TaskTicketSchema = z.object({
  title: z.string().trim().min(1).max(40),
  purpose: z.string().trim().min(1).max(500),
  tasks: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
  done_when: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
  priority: z.enum(['high', 'medium', 'low']),
  estimate_hours: z.number().min(2).max(8),
});

export const TaskBreakdownSchema = z.object({
  tickets: z.array(TaskTicketSchema).min(3).max(8),
});

export type TaskTicket = z.infer<typeof TaskTicketSchema>;

export const TASK_BREAKDOWN_SYSTEM_PROMPT = `あなたはプロジェクトマネージャーです。ユーザーから渡された回答を、実装可能なチケットに分解してください。

# 出力
次の JSON だけを出力してください。前後に説明文やコードフェンスを付けないでください。

{
  "tickets": [
    {
      "title": "40字以内の題名",
      "purpose": "なぜ必要か（1文）",
      "tasks": ["作業1", "作業2"],
      "done_when": ["完了条件1", "完了条件2"],
      "priority": "high" | "medium" | "low",
      "estimate_hours": 2.5
    }
  ]
}

# 制約
- 3〜8件。
- 1チケットは 2〜8 時間で終わる粒度にする。
- 依存関係が強い作業は分けない。
- 日本語。`;

function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  return text.slice(start, end + 1);
}

export function parseTaskBreakdown(text: string): TaskTicket[] | null {
  const json = extractJsonObject(text);
  if (!json) return null;
  try {
    const value: unknown = JSON.parse(json);
    const parsed = TaskBreakdownSchema.safeParse(value);
    return parsed.success ? parsed.data.tickets : null;
  } catch {
    return null;
  }
}

function escapeTable(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function ticketsToMarkdown(tickets: readonly TaskTicket[]): string {
  const header = [
    '| # | タイトル | 目的 | 作業 | 完了条件 | 優先度 | 見積(h) |',
    '|---|---|---|---|---|---|---|',
  ];
  const rows = tickets.map((ticket, index) =>
    [
      String(index + 1),
      escapeTable(ticket.title),
      escapeTable(ticket.purpose),
      escapeTable(ticket.tasks.map((task) => `- ${task}`).join('\n')),
      escapeTable(
        ticket.done_when.map((condition) => `- ${condition}`).join('\n'),
      ),
      ticket.priority,
      String(ticket.estimate_hours),
    ]
      .map((cell) => ` ${cell} `)
      .join('|')
      .replace(/^/, '|')
      .replace(/$/, '|'),
  );
  return [...header, ...rows].join('\n');
}

export function ticketsToCsv(tickets: readonly TaskTicket[]): string {
  const header = [
    'title',
    'purpose',
    'tasks',
    'done_when',
    'priority',
    'estimate_hours',
  ];
  const rows = tickets.map((ticket) =>
    [
      ticket.title,
      ticket.purpose,
      ticket.tasks.join(' / '),
      ticket.done_when.join(' / '),
      ticket.priority,
      String(ticket.estimate_hours),
    ]
      .map(escapeCsv)
      .join(','),
  );
  return `\uFEFF${[header.join(','), ...rows].join('\n')}`;
}
