import Link from 'next/link';
import {
  BookOpen,
  Boxes,
  Database,
  GitBranch,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  Settings,
  Users,
} from 'lucide-react';
import { WORKSPACE_EXPERTS, WORKSPACE_AGENT_COLOR_CLASS } from '@/lib/workspace/agents';
import type { WorkspaceContextProject } from '@/lib/workspace/repository';
import { cn } from '@/lib/utils/cn';

export function AppSidebar({
  projects,
  currentProjectId,
  currentExpert,
}: {
  projects: WorkspaceContextProject[];
  currentProjectId?: string;
  currentExpert?: string;
}) {
  const first = projects[0];
  const projectHref = (projectId: string, expert = 'team') =>
    `/projects/${encodeURIComponent(projectId)}?expert=${expert}&mode=project&ref=none`;

  const mainItems = [
    {
      label: 'プロジェクト一覧',
      href: '/',
      icon: LayoutGrid,
      active: !currentProjectId,
      disabled: false,
    },
    {
      label: 'AI共同開発（チャット）',
      href: first ? projectHref(first.id) : '#',
      icon: MessageSquare,
      active: Boolean(currentProjectId),
      disabled: !first,
    },
    {
      label: 'AIエージェント会議室',
      href: '#',
      icon: Users,
      active: false,
      disabled: true,
    },
    {
      label: '成果物データベース',
      href: '/artifacts',
      icon: Database,
      active: false,
      disabled: false,
    },
    {
      label: '開発工程マイルストーン',
      href: '#',
      icon: GitBranch,
      active: false,
      disabled: true,
    },
  ] as const;

  return (
    <aside className="hidden w-[260px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex size-9 items-center justify-center rounded-[11px] bg-blue text-surface">
          <Boxes size={18} aria-hidden="true" />
        </span>
        <div>
          <p className="text-[15px] font-bold leading-none tracking-tight">AIvengers</p>
          <p className="mt-1 text-[8px] font-semibold tracking-[0.16em] text-muted">
            STUDENT SUPPORT
          </p>
        </div>
      </div>

      <nav aria-label="メインメニュー" className="px-3">
        <p className="px-2 pb-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          MAIN MENU
        </p>
        <ul className="space-y-0.5">
          {mainItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.label}>
                {item.disabled ? (
                  <span
                    aria-disabled="true"
                    className="flex cursor-not-allowed items-center gap-2.5 rounded-button px-2.5 py-2 text-[11px] text-faint"
                  >
                    <Icon size={15} aria-hidden="true" />
                    {item.label}
                    <span className="ml-auto text-[8px]">準備中</span>
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    aria-current={item.active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-button px-2.5 py-2 text-[11px] font-medium transition-colors',
                      item.active
                        ? 'bg-blue-soft text-blue-ink'
                        : 'text-ink-2 hover:bg-surface-2',
                    )}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {item.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <nav aria-label="専門 AI" className="mt-5 px-3">
        <p className="px-2 pb-2 text-[9px] font-semibold tracking-[0.12em] text-muted">
          CO-DEV AI AGENTS
        </p>
        <ul className="space-y-0.5">
          {WORKSPACE_EXPERTS.map((agent) => (
            <li key={agent.id}>
              {first ? (
                <Link
                  href={projectHref(first.id, agent.id)}
                  aria-current={currentExpert === agent.id ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-button px-2.5 py-1.5 text-[11px]',
                    currentExpert === agent.id
                      ? 'bg-surface-2 text-ink'
                      : 'text-ink-2 hover:bg-surface-2',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 items-center justify-center rounded-chip text-[8px] font-bold text-surface',
                      WORKSPACE_AGENT_COLOR_CLASS[agent.id],
                    )}
                    aria-hidden="true"
                  >
                    {agent.short}
                  </span>
                  <span className="font-medium">{agent.name} AI</span>
                  {currentExpert === agent.id ? (
                    <span className="ml-auto text-[8px] font-medium text-blue-ink">
                      現在担当
                    </span>
                  ) : null}
                </Link>
              ) : (
                <span className="flex items-center gap-2.5 px-2.5 py-1.5 text-[11px] text-faint">
                  {agent.name} AI
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto border-t border-line px-3 py-3">
        <span className="flex items-center gap-2 rounded-button px-2.5 py-1.5 text-[10px] text-faint">
          <Settings size={14} aria-hidden="true" />
          プロジェクト設定
        </span>
        <Link
          href="/notes"
          className="mt-0.5 flex items-center gap-2 rounded-button px-2.5 py-1.5 text-[10px] text-ink-2 hover:bg-surface-2"
        >
          <BookOpen size={14} aria-hidden="true" />
          設計メモ
        </Link>
        <span className="mt-0.5 flex items-center gap-2 rounded-button px-2.5 py-1.5 text-[10px] text-faint">
          <HelpCircle size={14} aria-hidden="true" />
          システム学習ガイド
        </span>
      </div>
    </aside>
  );
}
