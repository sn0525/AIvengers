import { describe, expect, it } from 'vitest';
import {
  MAX_PROJECT_FILE_CHARS,
  isValidProjectFileOperation,
  normalizeProjectFilePath,
} from './file-types';

describe('project file paths', () => {
  it('normalizes safe relative paths', () => {
    expect(normalizeProjectFilePath('README.md')).toBe('README.md');
    expect(normalizeProjectFilePath('./docs/design.md')).toBe('docs/design.md');
    expect(normalizeProjectFilePath('src/機能/画面.tsx')).toBe(
      'src/機能/画面.tsx',
    );
  });

  it('rejects traversal and absolute paths', () => {
    expect(normalizeProjectFilePath('../secret.txt')).toBeNull();
    expect(normalizeProjectFilePath('a/../b.txt')).toBeNull();
    expect(normalizeProjectFilePath('/etc/passwd')).toBeNull();
    expect(normalizeProjectFilePath('C:/secret.txt')).toBeNull();
    expect(normalizeProjectFilePath('a\\b.txt')).toBeNull();
    expect(normalizeProjectFilePath('a//b.txt')).toBeNull();
  });

  it('validates file operations', () => {
    expect(
      isValidProjectFileOperation({
        action: 'write',
        path: 'README.md',
        content: 'hello',
      }),
    ).toBe(true);
    expect(
      isValidProjectFileOperation({
        action: 'write',
        path: '../README.md',
        content: 'hello',
      }),
    ).toBe(false);
    expect(
      isValidProjectFileOperation({
        action: 'write',
        path: 'large.txt',
        content: 'a'.repeat(MAX_PROJECT_FILE_CHARS + 1),
      }),
    ).toBe(false);
    expect(
      isValidProjectFileOperation({ action: 'delete', path: 'old.txt' }),
    ).toBe(true);
  });
});
