import { describe, expect, it, vi } from 'vitest';
import { ApiError, toErrorPayload } from './errors';

describe('toErrorPayload', () => {
  it('returns the API error body and status', () => {
    const result = toErrorPayload(
      new ApiError('VALIDATION_ERROR', 'name は必須です', 400, {
        details: [{ field: 'name', reason: 'required' }],
      }),
    );

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
    expect(result.body.error.message).toBe('name は必須です');
    expect(result.body.error.retryable).toBe(false);
    expect(result.body.error.details).toEqual([
      { field: 'name', reason: 'required' },
    ]);
  });

  it('hides unknown error details and returns 500', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = toErrorPayload(new Error('secret database error'));

    expect(result.status).toBe(500);
    expect(result.body.error.code).toBe('INTERNAL_ERROR');
    expect(result.body.error.message).not.toContain('secret');
    expect(result.body.error.retryable).toBe(true);
    spy.mockRestore();
  });
});
