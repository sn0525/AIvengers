import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogOut } from 'lucide-react';

import { AppSidebar } from './AppSidebar';
import type { WorkspaceContextProject } from '@/lib/workspace/repository';

export function AppShell({
  projects,
  currentProjectId,
  currentExpert,
  title,
  subtitle,
  progress,
  children,
}: {
  projects: WorkspaceContextProject[];
  currentProjectId?: string;
  currentExpert?: string;
  title: string;
  subtitle?: string;
  progress?: number;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh bg-paper text-ink">
      <AppSidebar
        projects={projects}
        currentProjectId={currentProjectId}
        currentExpert={currentExpert}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h1 className="truncate text-[14px] font-bold text-ink">{title}</h1>
            {progress !== undefined ? (
              <span className="shrink-0 rounded-chip bg-amber-soft px-2 py-0.5 text-[9px] font-medium text-amber">
                要件定義 {progress}%
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-blue-soft text-[11px] font-bold text-blue-ink">
              共
            </span>
            <div className="hidden sm:block">
              <p className="text-[10px] font-semibold leading-none">共有アクセス</p>
              <p className="mt-1 text-[8px] text-muted">パスコード保護</p>
            </div>
            <Link
              href="/api/auth/logout"
              aria-label="ログアウト"
              title="ログアウト"
              className="ml-1 inline-flex size-7 items-center justify-center rounded-button text-muted hover:bg-surface-2 hover:text-ink-2"
            >
              <LogOut size={14} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        {subtitle ? <p className="sr-only">{subtitle}</p> : null}
      </div>
    </div>
  );
}
