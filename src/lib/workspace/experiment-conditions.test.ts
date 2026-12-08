import { describe, expect, it } from 'vitest';
import {
  assignSessions,
  CONDITION_ROWS,
  forcedSettings,
  TASK_ROWS,
} from './experiment-conditions';

describe('assignSessions', () => {
  it('assigns four unique conditions, tasks, and positions for order 0-3', () => {
    for (let order = 0; order < 4; order += 1) {
      const sessions = assignSessions(order);
      expect(sessions).toHaveLength(4);
      expect(new Set(sessions.map((item) => item.condition)).size).toBe(4);
      expect(new Set(sessions.map((item) => item.taskNo)).size).toBe(4);
      expect(sessions.map((item) => item.position)).toEqual([1, 2, 3, 4]);
      expect(sessions.map((item) => item.condition)).toEqual([
        ...CONDITION_ROWS[order],
      ]);
      expect(sessions.map((item) => item.taskNo)).toEqual([
        ...TASK_ROWS[order],
      ]);
    }
  });

  it('rejects an invalid orderIndex', () => {
    expect(() => assignSessions(-1)).toThrow();
    expect(() => assignSessions(4)).toThrow();
  });
});

describe('forcedSettings', () => {
  it('maps each condition to fixed mode/RAG/multi settings', () => {
    expect(forcedSettings('A', 'architect')).toEqual({
      mode: 'single',
      useRag: false,
      useMulti: false,
      expertId: 'general',
    });
    expect(forcedSettings('B', 'architect')).toMatchObject({
      mode: 'expert',
      useRag: false,
      useMulti: false,
      expertId: 'architect',
    });
    expect(forcedSettings('C', 'architect')).toMatchObject({
      mode: 'rag',
      useRag: true,
      useMulti: false,
      expertId: 'architect',
    });
    expect(forcedSettings('D', 'architect')).toMatchObject({
      mode: 'multi',
      useRag: true,
      useMulti: true,
    });
  });
});
