'use client';

import { Users } from 'lucide-react';
import { useWorkspaceMode } from './WorkspaceModeProvider';
import { cn } from '@/lib/utils/cn';

export function ModeToggle() {
  const { mode, toggleMode } = useWorkspaceMode();
  const isMulti = mode === 'multi';

  return (
    <div className="mt-2 flex items-center justify-between rounded-button border border-line bg-surface px-2.5 py-2">
      <span className="flex items-center gap-1.5 text-[10px] font-medium text-ink-2">
        <Users size={12} className="text-muted" aria-hidden="true" />
        マルチエージェント
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={isMulti}
        aria-label="マルチエージェントを切り替える"
        onClick={toggleMode}
        className="flex items-center gap-1.5 rounded-button px-1 py-0.5"
      >
        <span
          className={cn(
            'text-[9px] font-medium',
            isMulti ? 'text-teal' : 'text-muted',
          )}
        >
          {isMulti ? 'ON' : 'OFF'}
        </span>
        <span
          className={cn(
            'flex h-4 w-7 items-center rounded-full p-0.5 transition-colors',
            isMulti ? 'bg-teal' : 'bg-line-2',
          )}
          aria-hidden="true"
        >
          <span
            className={cn(
              'size-3 rounded-full bg-surface transition-transform',
              isMulti ? 'translate-x-3' : 'translate-x-0',
            )}
          />
        </span>
      </button>
    </div>
  );
}
