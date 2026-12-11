import { describe, expect, it } from 'vitest';
import {
  parseTaskBreakdown,
  TaskBreakdownSchema,
  ticketsToCsv,
  ticketsToMarkdown,
  type TaskTicket,
} from './task-breakdown';

const ticket = (index: number): TaskTicket => ({
  title: `チケット${index}`,
  purpose: '目的',
  tasks: ['作業1', '作業2'],
  done_when: ['完了1', '完了2'],
  priority: 'high',
  estimate_hours: 2.5,
});

describe('TaskBreakdownSchema', () => {
  it('accepts 3 to 8 valid tickets', () => {
    expect(
      TaskBreakdownSchema.safeParse({
        tickets: [ticket(1), ticket(2), ticket(3)],
      }).success,
    ).toBe(true);
  });

  it('rejects fewer than 3 tickets and invalid fields', () => {
    expect(
      TaskBreakdownSchema.safeParse({
        tickets: [ticket(1), ticket(2)],
      }).success,
    ).toBe(false);
    expect(
      TaskBreakdownSchema.safeParse({
        tickets: [
          { ...ticket(1), title: '' },
          ticket(2),
          { ...ticket(3), estimate_hours: 1 },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('parseTaskBreakdown', () => {
  it('extracts JSON from prose/code fences', () => {
    const text = `説明です\n\`\`\`json\n${JSON.stringify({
      tickets: [ticket(1), ticket(2), ticket(3)],
    })}\n\`\`\``;
    expect(parseTaskBreakdown(text)).toHaveLength(3);
  });

  it('returns null for invalid JSON or schema', () => {
    expect(parseTaskBreakdown('not json')).toBeNull();
    expect(
      parseTaskBreakdown(JSON.stringify({ tickets: [ticket(1)] })),
    ).toBeNull();
  });
});

describe('ticket exports', () => {
  const tickets = [ticket(1), ticket(2), ticket(3)];

  it('creates a Markdown table with all tickets', () => {
    const markdown = ticketsToMarkdown(tickets);
    expect(markdown).toContain('| # | タイトル |');
    expect(markdown).toContain('チケット1');
    expect(markdown).toContain('チケット3');
  });

  it('creates CSV without source answer content', () => {
    const csv = ticketsToCsv(tickets);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      '\uFEFFtitle,purpose,tasks,done_when,priority,estimate_hours',
    );
    expect(lines).toHaveLength(4);
    expect(csv).toContain('"チケット1"');
    expect(csv).not.toContain('質問本文');
  });
});
