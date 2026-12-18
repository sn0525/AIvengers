import { NextResponse } from "next/server";

export type ErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "DB_ERROR"
  | "AI_TIMEOUT"
  | "AI_API_ERROR";

const retryableMap: Record<ErrorCode, boolean> = {
  INVALID_INPUT: false,
  NOT_FOUND: false,
  DB_ERROR: true,
  AI_TIMEOUT: true,
  AI_API_ERROR: true,
};

export function errorResponse(code: ErrorCode, message: string, status: number) {
  return NextResponse.json(
    { error: { code, message, retryable: retryableMap[code] } },
    { status }
  );
}