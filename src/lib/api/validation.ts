import { ApiError, type ApiErrorDetail } from './errors';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(field: string, reason: string, message: string): never {
  const details: ApiErrorDetail[] = [{ field, reason }];
  throw new ApiError('VALIDATION_ERROR', message, 400, { details });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError('VALIDATION_ERROR', 'JSONの形式が正しくありません', 400);
  }
  if (!isRecord(body)) {
    throw new ApiError('VALIDATION_ERROR', 'JSONオブジェクトを送信してください', 400);
  }
  return body;
}

export function requiredString(
  body: Record<string, unknown>,
  field: string,
  options: { max?: number; min?: number } = {},
): string {
  const { max = 4000, min = 1 } = options;
  const value = body[field];
  if (typeof value !== 'string') {
    fail(field, 'required', `${field} は必須です`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    fail(field, 'too_short', `${field} は${min}文字以上で指定してください`);
  }
  if (trimmed.length > max) {
    fail(field, 'too_long', `${field} は${max}文字以内で指定してください`);
  }
  return trimmed;
}

export function optionalString(
  body: Record<string, unknown>,
  field: string,
  options: { max?: number } = {},
): string | undefined {
  const { max = 4000 } = options;
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    fail(field, 'invalid_type', `${field} は文字列で指定してください`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    fail(field, 'too_long', `${field} は${max}文字以内で指定してください`);
  }
  return trimmed;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function requiredUuid(
  body: Record<string, unknown>,
  field: string,
): string {
  const value = body[field];
  if (typeof value !== 'string' || !isUuid(value)) {
    fail(field, 'invalid_uuid', `${field} はUUIDで指定してください`);
  }
  return value;
}

export function optionalUuid(
  body: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !isUuid(value)) {
    fail(field, 'invalid_uuid', `${field} はUUIDで指定してください`);
  }
  return value;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function optionalDate(
  body: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    fail(field, 'invalid_date', `${field} はYYYY-MM-DDで指定してください`);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    fail(field, 'invalid_date', `${field} は実在する日付で指定してください`);
  }
  return value;
}

export function parseLimit(value: string | null): number {
  if (value === null || value === '') return 30;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new ApiError('VALIDATION_ERROR', 'limit は1〜100で指定してください', 400, {
      details: [{ field: 'limit', reason: 'out_of_range' }],
    });
  }
  return n;
}

export function parseBefore(value: string | null): string | undefined {
  if (value === null || value === '') return undefined;
  const t = Date.parse(value);
  if (Number.isNaN(t)) {
    throw new ApiError('VALIDATION_ERROR', 'before はISO日時で指定してください', 400, {
      details: [{ field: 'before', reason: 'invalid_datetime' }],
    });
  }
  return new Date(t).toISOString();
}
