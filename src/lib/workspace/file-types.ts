export type ProjectFileRecord = {
  id: string;
  projectId: string;
  path: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type ProjectFileWriteOperation = {
  action: 'write';
  path: string;
  content: string;
};

export type ProjectFileDeleteOperation = {
  action: 'delete';
  path: string;
};

export type ProjectFileOperation =
  | ProjectFileWriteOperation
  | ProjectFileDeleteOperation;

export type ProjectFileProposal = {
  summary: string;
  operations: ProjectFileOperation[];
};

export const MAX_PROJECT_FILE_CHARS = 20000;
export const MAX_FILE_OPERATIONS = 5;
export const MAX_PROJECT_FILES = 100;
export const MAX_AI_FILE_CONTEXT_CHARS = 60000;

export function normalizeProjectFilePath(value: string): string | null {
  let path = value.trim();
  if (!path) return null;
  if (path.startsWith('./')) path = path.slice(2);
  if (!path || path.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  if (path.startsWith('/') || path.includes('\\')) return null;
  if (/^[A-Za-z]:/.test(path)) return null;

  const segments = path.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    return null;
  }
  if (segments.length > 8) return null;
  return segments.join('/');
}

export function isValidProjectFileOperation(
  value: unknown,
): value is ProjectFileOperation {
  if (typeof value !== 'object' || value === null) return false;
  const operation = value as { action?: unknown; path?: unknown; content?: unknown };
  if (operation.action !== 'write' && operation.action !== 'delete') {
    return false;
  }
  if (typeof operation.path !== 'string' || !normalizeProjectFilePath(operation.path)) {
    return false;
  }
  if (operation.action === 'write') {
    return (
      typeof operation.content === 'string' &&
      operation.content.length <= MAX_PROJECT_FILE_CHARS
    );
  }
  return true;
}
