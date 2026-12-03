export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNPROCESSABLE_ENTITY'
  | 'RATE_LIMITED'
  | 'AI_RATE_LIMITED'
  | 'AI_NOT_CONFIGURED'
  | 'AI_AUTH_ERROR'
  | 'AI_QUOTA_EXCEEDED'
  | 'AI_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'AI_BAD_RESPONSE'
  | 'DATABASE_ERROR'
  | 'INTERNAL_ERROR';

export type ApiErrorDetail = {
  field?: string;
  reason: string;
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: ApiErrorDetail[] | Record<string, unknown>;

  constructor(
    code: ApiErrorCode,
    message: string,
    status = 400,
    options: {
      retryable?: boolean;
      details?: ApiErrorDetail[] | Record<string, unknown>;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }
}

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[] | Record<string, unknown>;
    retryable: boolean;
  };
};

export function toErrorPayload(error: unknown): {
  status: number;
  body: ApiErrorBody;
} {
  if (error instanceof ApiError) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
          retryable: error.retryable,
        },
      },
    };
  }

  console.error('Unhandled API error', error);
  return {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'サーバー内部でエラーが発生しました',
        retryable: true,
      },
    },
  };
}
