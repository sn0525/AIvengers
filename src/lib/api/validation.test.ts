import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import {
  isUuid,
  optionalDate,
  optionalString,
  parseBefore,
  parseLimit,
  readJson,
  requiredString,
  requiredUuid,
} from './validation';

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(code);
    return;
  }
  throw new Error('例外が発生しませんでした');
}

describe('validation', () => {
  it('reads a JSON object', async () => {
    const request = new Request('http://localhost/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'test' }),
    });
    await expect(readJson(request)).resolves.toEqual({ name: 'test' });
  });

  it('rejects a non-object JSON body', async () => {
    const request = new Request('http://localhost/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(['test']),
    });
    await expect(readJson(request)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('validates required/optional strings', () => {
    expect(requiredString({ name: '  test  ' }, 'name')).toBe('test');
    expect(optionalString({}, 'description')).toBeUndefined();
    expect(optionalString({ description: '' }, 'description')).toBe('');
    expectCode(() => requiredString({}, 'name'), 'VALIDATION_ERROR');
    expectCode(
      () => requiredString({ name: 'a'.repeat(101) }, 'name', { max: 100 }),
      'VALIDATION_ERROR',
    );
  });

  it('validates UUIDs and dates', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(isUuid(id)).toBe(true);
    expect(requiredUuid({ projectId: id }, 'projectId')).toBe(id);
    expectCode(
      () => requiredUuid({ projectId: '1' }, 'projectId'),
      'VALIDATION_ERROR',
    );
    expect(optionalDate({ dueDate: '2026-12-10' }, 'dueDate')).toBe(
      '2026-12-10',
    );
    expectCode(
      () => optionalDate({ dueDate: '2026-02-30' }, 'dueDate'),
      'VALIDATION_ERROR',
    );
  });

  it('parses pagination', () => {
    expect(parseLimit(null)).toBe(30);
    expect(parseLimit('100')).toBe(100);
    expectCode(() => parseLimit('101'), 'VALIDATION_ERROR');
    expect(parseBefore('2026-12-03T10:00:00+09:00')).toBe(
      '2026-12-03T01:00:00.000Z',
    );
    expectCode(() => parseBefore('not-a-date'), 'VALIDATION_ERROR');
  });
});
