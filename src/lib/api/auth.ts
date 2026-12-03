import { ApiError } from './errors';
import { isUuid } from './validation';

// Must版の固定ユーザー。認証（#1813）導入までの暫定。
export const DEFAULT_DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

export function getDemoUserId(): string {
  const value = process.env.DEMO_USER_ID?.trim() || DEFAULT_DEMO_USER_ID;
  if (!isUuid(value)) {
    throw new ApiError(
      'INTERNAL_ERROR',
      'DEMO_USER_ID の形式が正しくありません',
      500,
    );
  }
  return value;
}
