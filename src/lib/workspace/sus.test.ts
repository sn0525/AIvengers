import { describe, expect, it } from 'vitest';
import { calculateSusScore, isSusAnswers } from './sus';

describe('calculateSusScore', () => {
  it('computes 0, 50, and 100 for the standard patterns', () => {
    expect(calculateSusScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(calculateSusScore(Array(10).fill(1))).toBe(50);
    expect(calculateSusScore(Array(10).fill(5))).toBe(50);
    expect(calculateSusScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(calculateSusScore(Array(10).fill(3))).toBe(50);
  });

  it('rejects missing or out-of-range answers', () => {
    expect(() => calculateSusScore([1, 2, 3])).toThrow();
    expect(() => calculateSusScore([1, 2, 3, 4, 5, 1, 2, 3, 4, 6])).toThrow();
  });
});

describe('isSusAnswers', () => {
  it('accepts only ten integers from 1 to 5', () => {
    expect(isSusAnswers(Array(10).fill(3))).toBe(true);
    expect(isSusAnswers(Array(9).fill(3))).toBe(false);
    expect(isSusAnswers([...Array(9).fill(3), 6])).toBe(false);
  });
});
