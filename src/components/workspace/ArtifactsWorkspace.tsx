'use client';

import { useRef, useState } from 'react';
import { Bookmark, CheckSquare, ListChecks } from 'lucide-react';
import type { WorkspaceArtifact } from '@/lib/workspace/artifacts-repository';
import type { WorkspaceDecisionRecord } from '@/lib/workspace/decisions-repository';
import { cn } from '@/lib/utils/cn';
import { nextTabIndex } from '@/lib/utils/tabs';
import { ArtifactPanel } from './ArtifactPanel';
import { DecisionPanel } from './DecisionPanel';
import {
  TaskWorkspace,
  type SavedTicket,
  type TaskSource,
} from './TaskWorkspace';

type ArtifactTab = 'artifacts' | 'decisions' | 'tasks';

const TABS: { id: ArtifactTab; label: string; icon: typeof Bookmark }[] = [
  { id: 'artifacts', label: '成果物', icon: Bookmark },
  { id: 'decisions', label: '決定事項', icon: CheckSquare },
  { id: 'tasks', label: 'タスク', icon: ListChecks },
];

export function ArtifactsWorkspace({
  initialArtifacts,
  initialDecisions,
  initialNextCode,
  taskSources,
  initialTickets,
  initialTab,
  initialMessageId,
}: {
  initialArtifacts: WorkspaceArtifact[];
  initialDecisions: WorkspaceDecisionRecord[];
  initialNextCode: string;
  taskSources: TaskSource[];
  initialTickets: SavedTicket[];
  initialTab: ArtifactTab;
  initialMessageId?: string;
}) {
  const [tab, setTab] = useState<ArtifactTab>(initialTab);
  const tabRefs = useRef<Record<ArtifactTab, HTMLButtonElement | null>>({
    artifacts: null,
    decisions: null,
    tasks: null,
  });
  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const next = nextTabIndex(event.key, index, TABS.length);
    if (next === null) return;
    event.preventDefault();
    const nextTab = TABS[next].id;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-ink">成果物・決定事項</h2>
          <p className="mt-1 text-[11px] text-muted">
            対話から保存した成果物、決定事項、タスク案を編集・再利用します。
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="成果物画面の表示"
        className="mt-4 flex flex-wrap items-center gap-1 border-b border-line"
      >
        {TABS.map((item, index) => {
          const Icon = item.icon;
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              ref={(element) => {
                tabRefs.current[item.id] = element;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`artifacts-panel-${item.id}`}
              id={`artifacts-tab-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={cn(
                'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[10px] font-medium transition-colors',
                selected
                  ? 'border-blue text-blue-ink'
                  : 'border-transparent text-muted hover:text-ink-2',
              )}
            >
              <Icon size={12} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`artifacts-panel-${tab}`}
        aria-labelledby={`artifacts-tab-${tab}`}
        tabIndex={0}
        className="mt-4"
      >
        {tab === 'artifacts' ? (
          <ArtifactPanel initialArtifacts={initialArtifacts} />
        ) : null}
        {tab === 'decisions' ? (
          <DecisionPanel
            initialDecisions={initialDecisions}
            initialNextCode={initialNextCode}
          />
        ) : null}
        {tab === 'tasks' ? (
          <TaskWorkspace
            sources={taskSources}
            initialTickets={initialTickets}
            initialMessageId={initialMessageId}
          />
        ) : null}
      </div>
    </div>
  );
}
