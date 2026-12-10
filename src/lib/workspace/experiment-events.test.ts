import { describe, expect, it } from 'vitest';
import {
  isExperimentEventType,
  sanitizeEventPayload,
} from './experiment-events';

describe('experiment event payload', () => {
  it('keeps only allowed keys and primitive values', () => {
    const payload = sanitizeEventPayload('question_submitted', {
      promptLength: 42,
      expertId: 'architect',
      mode: 'multi',
      useRag: true,
      useMulti: true,
      question: '自由文は捨てる',
      content: '回答本文も捨てる',
      nested: { text: 'x' },
    });
    expect(payload).toEqual({
      promptLength: 42,
      expertId: 'architect',
      mode: 'multi',
      useRag: true,
      useMulti: true,
    });
    expect(JSON.stringify(payload)).not.toContain('自由文');
  });

  it('drops arrays and objects even under allowed-looking names', () => {
    expect(
      sanitizeEventPayload('answer_completed', {
        coverage: 0.5,
        tokensIn: 10,
        extra: ['x'],
        note: { body: 'text' },
      }),
    ).toEqual({ coverage: 0.5, tokensIn: 10 });
  });

  it('accepts only known event types', () => {
    expect(isExperimentEventType('task_start')).toBe(true);
    expect(isExperimentEventType('unknown_event')).toBe(false);
  });
});
