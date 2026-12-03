import { describe, expect, it } from 'vitest';
import { buildChatMessages, buildSystemPrompt, type PromptInput } from './prompt';

const input: PromptInput = {
  specialist: {
    name: 'SE AI',
    roleDescription: '要件の整理・システム設計',
    personality: '丁寧',
    systemPrompt: 'あなたはSE AIです。',
  },
  projectName: 'タスク管理アプリ',
  currentPhaseName: '設計',
  phases: [
    { name: '要件定義', status: 'done' },
    { name: '設計', status: 'in_progress' },
  ],
  context: [{ kind: 'decision', content: 'DBはPostgreSQL' }],
  artifacts: [{ title: '要件定義書', kind: 'requirements' }],
  history: [
    { role: 'user', content: '要件を整理したい' },
    { role: 'assistant', content: 'まず利用者を決めましょう', specialistName: 'PM AI' },
  ],
  userContent: '設計を始めたい',
};

describe('prompt', () => {
  it('builds a system prompt with role, phase, context and artifacts', () => {
    const prompt = buildSystemPrompt(input);
    expect(prompt).toContain('SE AI');
    expect(prompt).toContain('要件の整理・システム設計');
    expect(prompt).toContain('現在の工程');
    expect(prompt).toContain('DBはPostgreSQL');
    expect(prompt).toContain('要件定義書');
    expect(prompt).toContain('なぜこの作業が必要か');
  });

  it('builds chat messages with history and the current user message', () => {
    const messages = buildChatMessages(input);
    expect(messages[0].role).toBe('system');
    expect(messages[1]).toEqual({ role: 'user', content: '要件を整理したい' });
    expect(messages[2]).toEqual({
      role: 'assistant',
      content: '【PM AI】まず利用者を決めましょう',
    });
    expect(messages[messages.length - 1]).toEqual({
      role: 'user',
      content: '設計を始めたい',
    });
  });

  it('keeps only the latest 20 history items', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      role: 'user' as const,
      content: `message-${i}`,
    }));
    const messages = buildChatMessages({ ...input, history: many });
    expect(messages.some((m) => m.content === 'message-0')).toBe(false);
    expect(messages.some((m) => m.content === 'message-24')).toBe(true);
  });
});
