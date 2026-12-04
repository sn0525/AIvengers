'use client';

import { PanelLeft, PanelRight } from 'lucide-react';
import { useWorkspaceDrawer } from './WorkspaceDrawerProvider';
import { cn } from '@/lib/utils/cn';

const TOGGLE_CLASS =
  'flex size-8 items-center justify-center rounded-button border border-line bg-surface text-ink-2 transition-colors hover:bg-surface-2';

export function DrawerToggles() {
  const {
    leftOpen,
    rightOpen,
    openLeft,
    closeLeft,
    openRight,
    closeRight,
  } = useWorkspaceDrawer();

  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={leftOpen ? '左パネルを閉じる' : '左パネルを開く'}
        aria-controls="workspace-left-panel"
        aria-expanded={leftOpen}
        title={leftOpen ? '左パネルを閉じる' : '左パネルを開く'}
        onClick={(event) => {
          event.currentTarget.focus();
          if (leftOpen) {
            closeLeft();
          } else {
            openLeft();
          }
        }}
        className={cn(TOGGLE_CLASS, 'lg:hidden')}
      >
        <PanelLeft size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={rightOpen ? '右パネルを閉じる' : '右パネルを開く'}
        aria-controls="workspace-right-panel"
        aria-expanded={rightOpen}
        title={rightOpen ? '右パネルを閉じる' : '右パネルを開く'}
        onClick={(event) => {
          event.currentTarget.focus();
          if (rightOpen) {
            closeRight();
          } else {
            openRight();
          }
        }}
        className={cn(TOGGLE_CLASS, 'xl:hidden')}
      >
        <PanelRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
