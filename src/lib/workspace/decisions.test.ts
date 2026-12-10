import { describe, expect, it } from 'vitest';
import { nextDecisionCode } from './decisions';

describe('nextDecisionCode', () => {
  it('starts at D-01 when there are no decisions', () => {
    expect(nextDecisionCode([])).toBe('D-01');
  });

  it('continues sequentially from the maximum code', () => {
    expect(nextDecisionCode(['D-01', 'D-02'])).toBe('D-03');
    expect(nextDecisionCode(['D-02', 'D-09', 'D-03'])).toBe('D-10');
  });

  it('ignores malformed codes and handles three digits', () => {
    expect(nextDecisionCode(['D-99', 'X-01', 'D-abc'])).toBe('D-100');
  });
});
