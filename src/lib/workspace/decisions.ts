export type WorkspaceDecisionStatus = 'proposed' | 'agreed' | 'rejected';

export const WORKSPACE_DECISION_STATUSES = [
  'proposed',
  'agreed',
  'rejected',
] as const;

const DECISION_CODE_PATTERN = /^D-(\d+)$/;

/**
 * 既存コードの最大番号 + 1 を D-01 形式で返す。
 * 形式外のコードは無視する。
 */
export function nextDecisionCode(codes: readonly string[]): string {
  let max = 0;
  for (const code of codes) {
    const match = DECISION_CODE_PATTERN.exec(code);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isInteger(value) && value > max) max = value;
  }
  return `D-${String(max + 1).padStart(2, '0')}`;
}
