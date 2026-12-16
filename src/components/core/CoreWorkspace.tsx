'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Loader2,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Square,
  Trash2,
  Users,
  History,
  X,
} from 'lucide-react';
import {
  WORKSPACE_AGENTS,
  WORKSPACE_EXPERTS,
  WORKSPACE_AGENT_COLOR_CLASS,
  getWorkspaceAgent,
  type WorkspaceAgent,
} from '@/lib/workspace/agents';
import type {
  WorkspaceChatMessage,
  WorkspaceConversation,
  WorkspaceConversationExpert,
  WorkspaceConversationMode,
} from '@/lib/workspace/chat-types';
import type {
  WorkspaceContext,
  WorkspaceContextProject,
} from '@/lib/workspace/repository';
import type { ChatAgentProgress, ChatFinishResult } from '@/hooks/useChatStream';
import { useChatStream } from '@/hooks/useChatStream';
import type { WorkspaceCitation } from '@/lib/workspace/rag-types';
import type { DevelopmentTheme } from '@/lib/workspace/theme-types';
import { cn } from '@/lib/utils/cn';
import { SkipLink } from '@/components/workspace/SkipLink';
import { ConfirmDialog } from '@/components/workspace/ConfirmDialog';
import { AnswerSaveDialog } from '@/components/workspace/AnswerSaveDialog';
import {
  DiscussionLog,
  MarkdownContent,
  MultiAgentStrip,
  ReasoningPanel,
  SingleAgentStrip,
} from '@/components/workspace/ChatAgentStrip';

type CoreMessage = WorkspaceChatMessage & {
  mode?: 'single' | 'multi';
  agents?: ChatAgentProgress[];
  citations?: WorkspaceCitation[];
  localStatus?: 'streaming' | 'done' | 'stopped' | 'error';
};


const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function formatTime(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

function resolveAgent(expertId: string | null): WorkspaceAgent {
  if (expertId === 'general') return getWorkspaceAgent('general');
  return (
    WORKSPACE_AGENTS.find((agent) => agent.id === expertId) ??
    getWorkspaceAgent('se')
  );
}

function noteTitle(content: string): string {
  const line =
    content
      .split('\n')
      .map((item) => item.trim())
      .find((item) => item && !item.startsWith('#')) ?? '設計メモ';
  const plain = line
    .replace(/[#*_`[\]()>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `設計メモ: ${plain.slice(0, 80) || '無題'}`;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function expertLabel(expertKey: WorkspaceConversationExpert): string {
  return expertKey === 'team'
    ? '5 体チーム'
    : `${getWorkspaceAgent(expertKey).name} AI`;
}

const NEXT_EXPERT: Partial<
  Record<WorkspaceConversationExpert, WorkspaceConversationExpert>
> = {
  pm: 'se',
  se: 'uiux',
  uiux: 'db',
  db: 'qa',
  qa: 'pm',
};

function workspaceHref(
  projectId: string,
  expertKey: WorkspaceConversationExpert,
  mode: WorkspaceConversationMode,
  referenceKeys: readonly WorkspaceConversationExpert[],
  conversationId?: string,
): string {
  const params = new URLSearchParams({
    expert: expertKey,
    mode,
    ref: referenceKeys.length > 0 ? referenceKeys.join(',') : 'none',
  });
  if (conversationId) params.set('conversation', conversationId);
  return `/projects/${encodeURIComponent(projectId)}?${params.toString()}`;
}

function ProjectTabs({
  projects,
  projectId,
  expertKey,
  mode,
  referenceKeys,
}: {
  projects: WorkspaceContextProject[];
  projectId: string;
  expertKey: WorkspaceConversationExpert;
  mode: WorkspaceConversationMode;
  referenceKeys: WorkspaceConversationExpert[];
}) {
  return (
    <section aria-label="プロジェクト" className="rounded-card border border-line bg-surface p-2.5">
      <h2 className="px-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
        プロジェクト
      </h2>
      <ul className="mt-1.5 space-y-0.5">
        {projects.map((project) => {
          const active = project.id === projectId;
          return (
            <li key={project.id}>
              <Link
                href={workspaceHref(project.id, expertKey, mode, referenceKeys)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'block truncate rounded-button px-2 py-1.5 text-[11px] font-medium',
                  active
                    ? 'bg-blue-soft text-blue-ink'
                    : 'text-ink-2 hover:bg-surface-2',
                )}
              >
                {project.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ExpertTabs({
  projectId,
  expertKey,
  mode,
  referenceKeys,
}: {
  projectId: string;
  expertKey: WorkspaceConversationExpert;
  mode: WorkspaceConversationMode;
  referenceKeys: WorkspaceConversationExpert[];
}) {
  return (
    <section aria-label="相談相手" className="mt-3 rounded-card border border-line bg-surface p-2.5">
      <h2 className="px-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
        相談相手
      </h2>
      <ul className="mt-1.5 space-y-0.5">
        <li>
          <Link
            href={workspaceHref(projectId, 'team', mode, referenceKeys)}
            aria-current={expertKey === 'team' ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-button px-2 py-1.5 text-[11px] font-medium',
              expertKey === 'team'
                ? 'bg-blue-soft text-blue-ink'
                : 'text-ink-2 hover:bg-surface-2',
            )}
          >
            <Users size={13} aria-hidden="true" />
            5 体チーム
          </Link>
        </li>
        {WORKSPACE_EXPERTS.map((agent) => {
          const active = expertKey === agent.id;
          return (
            <li key={agent.id}>
              <Link
                href={workspaceHref(projectId, agent.id as WorkspaceConversationExpert, mode, referenceKeys)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-button px-2 py-1.5 text-[11px] font-medium',
                  active
                    ? 'bg-blue-soft text-blue-ink'
                    : 'text-ink-2 hover:bg-surface-2',
                )}
              >
                <span
                  className={cn(
                    'flex size-4 items-center justify-center rounded-chip text-[8px] font-bold text-surface',
                    WORKSPACE_AGENT_COLOR_CLASS[agent.id],
                  )}
                  aria-hidden="true"
                >
                  {agent.short}
                </span>
                {agent.name} AI
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReferenceSelector({
  projectId,
  conversationId,
  expertKey,
  mode,
  referenceKeys,
  disabled,
}: {
  projectId: string;
  conversationId: string;
  expertKey: WorkspaceConversationExpert;
  mode: WorkspaceConversationMode;
  referenceKeys: WorkspaceConversationExpert[];
  disabled: boolean;
}) {
  const router = useRouter();
  const options = [
    { key: 'team' as const, label: '5 体チーム' },
    ...WORKSPACE_EXPERTS.map((agent) => ({
      key: agent.id as WorkspaceConversationExpert,
      label: `${agent.name} AI`,
    })),
  ].filter((option) => option.key !== expertKey);

  const toggle = (key: WorkspaceConversationExpert) => {
    const next = referenceKeys.includes(key)
      ? referenceKeys.filter((item) => item !== key)
      : [...referenceKeys, key];
    router.push(workspaceHref(projectId, expertKey, mode, next, conversationId));
  };

  return (
    <details className="relative">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-chip border border-line bg-surface px-2 py-1 text-[10px] font-medium text-ink-2 hover:bg-surface-2">
        参照を編集
        <span className="rounded bg-surface-2 px-1 font-mono text-[9px] text-muted">
          {referenceKeys.length}
        </span>
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-56 rounded-panel border border-line bg-surface p-2 shadow-pop">
        <p className="px-1 text-[9px] leading-[1.6] text-muted">
          他の専門 AI の発言を参考にします。現在の会話は含みません。
        </p>
        <ul className="mt-1.5 space-y-0.5">
          {options.map((option) => (
            <li key={option.key}>
              <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[10px] text-ink-2 hover:bg-surface-2">
                <input
                  type="checkbox"
                  checked={referenceKeys.includes(option.key)}
                  disabled={disabled}
                  onChange={() => toggle(option.key)}
                  className="size-3 accent-blue"
                />
                {option.label}
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-1 border-t border-line px-1 pt-1 text-[9px] text-muted">
          会話を切り替えると参照設定も保持されます。
        </p>
      </div>
    </details>
  );
}

function EmptyWorkspace({ expertKey }: { expertKey: WorkspaceConversationExpert }) {
  const isTeam = expertKey === 'team';
  const agent = isTeam ? null : getWorkspaceAgent(expertKey);
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-12 text-center">
      <span
        className={cn(
          'flex size-10 items-center justify-center rounded-button',
          isTeam ? 'bg-blue-soft text-blue' : 'bg-surface-2 text-ink-2',
        )}
      >
        {isTeam ? <Users size={18} aria-hidden="true" /> : agent?.short}
      </span>
      <h1 className="mt-3 text-[20px] font-bold text-ink">
        {isTeam ? '5 体の専門 AI に相談する' : `${agent?.name} AI と会話する`}
      </h1>
      <p className="mt-2 max-w-md text-[12.5px] leading-[1.9] text-muted">
        {isTeam
          ? 'PM・SE・UI/UX・DB・QA の観点からレビューし、PM が 1 つの答えにまとめます。'
          : `${agent?.name} AI が、このプロジェクトの資料を根拠に回答します。`}
      </p>
      <p className="mt-3 text-[10px] text-muted">
        下の「抜けを探す」から始めるのがおすすめです。
      </p>
    </section>
  );
}

function UserBubble({ message }: { message: CoreMessage }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <p className="text-[9px] text-muted">あなた · {formatTime(message.createdAt)}</p>
      <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-card border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] leading-[1.9] text-ink-2">
        {message.content}
      </p>
    </div>
  );
}

function CitationList({
  citations,
  activeMarker,
  onSelect,
}: {
  citations: readonly WorkspaceCitation[];
  activeMarker: number | null;
  onSelect: (marker: number | null) => void;
}) {
  if (citations.length === 0) return null;
  return (
    <div className="mt-3 rounded-panel border border-line bg-surface-2">
      <div className="border-b border-line px-3 py-2 text-[10px] font-semibold text-ink-2">
        根拠 {citations.length} 件
      </div>
      <ul className="divide-y divide-line">
        {citations.map((citation) => (
          <li key={citation.id}>
            <button
              type="button"
              onClick={() =>
                onSelect(activeMarker === citation.marker ? null : citation.marker)
              }
              className={cn(
                'w-full px-3 py-2 text-left transition-colors hover:bg-surface',
                activeMarker === citation.marker && 'bg-surface',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex size-4 items-center justify-center rounded-chip bg-blue font-mono text-[9px] font-bold text-surface">
                  {citation.marker}
                </span>
                <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-ink-2">
                  {citation.documentTitle}
                </span>
                <span className="shrink-0 text-[9px] text-muted">
                  {citation.heading || '本文'}
                </span>
              </div>
              {activeMarker === citation.marker ? (
                <p className="mt-2 whitespace-pre-wrap border-l-2 border-line-2 pl-2 text-[11px] leading-[1.8] text-ink-2">
                  {citation.quote || '原文を表示できません'}
                </p>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnswerBlock({
  message,
  projectId,
  onSave,
  saving,
  saved,
}: {
  message: CoreMessage;
  projectId: string;
  onSave: (message: CoreMessage) => void;
  saving: boolean;
  saved: boolean;
}) {
  const agent = resolveAgent(message.expertId);
  const isMulti = message.mode === 'multi';
  const citations = message.citations ?? [];
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [showReasoning, setShowReasoning] = useState(false);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const canPersist = Boolean(message.content.trim()) && isUuid(message.id);

  return (
    <article className="rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3">
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-chip text-[11px] font-bold text-surface',
            WORKSPACE_AGENT_COLOR_CLASS[agent.id],
          )}
          aria-hidden="true"
        >
          {agent.short}
        </span>
        <div className="min-w-0">
          <h2 className="text-[13px] font-bold leading-[1.5] text-ink">
            {isMulti ? '5 体の専門 AI チーム' : `${agent.name} AI`}
          </h2>
          <p className="text-[9px] text-muted">
            {isMulti ? 'チームレビュー' : '個別回答'} · {formatTime(message.createdAt)}
          </p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1 rounded-chip bg-teal-soft px-2 py-0.5 text-[9px] font-medium text-teal">
          完了
        </span>
      </div>

      <div className="px-4 py-4">
        {isMulti ? (
          <>
            <MultiAgentStrip agents={message.agents ?? []} />
            {message.agents && message.agents.length > 0 ? (
              <DiscussionLog agents={message.agents} />
            ) : null}
          </>
        ) : (
          <SingleAgentStrip
            agentId={message.expertId}
            status="done"
            tokensIn={message.tokensIn}
            tokensOut={message.tokensOut}
            latencyMs={message.latencyMs}
          />
        )}

        {message.reasoning ? (
          <button
            type="button"
            onClick={() => setShowReasoning((value) => !value)}
            className="mt-3 text-[10px] font-medium text-muted hover:text-ink-2"
          >
            思考の過程を{showReasoning ? '閉じる' : '見る'}
          </button>
        ) : null}
        {showReasoning && message.reasoning ? (
          <ReasoningPanel reasoning={message.reasoning} streaming={false} />
        ) : null}

        <div className="mt-3">
          <MarkdownContent
            content={message.content}
            citations={citations}
            activeCitation={activeCitation}
            onCitationClick={(marker) => setActiveCitation(marker)}
          />
        </div>

        <CitationList
          citations={citations}
          activeMarker={activeCitation}
          onSelect={setActiveCitation}
        />

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => onSave(message)}
            disabled={saving || saved}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-button px-3 py-1.5 text-[10px] font-medium',
              saved
                ? 'bg-teal-soft text-teal'
                : 'bg-blue text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint',
            )}
          >
            {saving ? (
              <Loader2 size={11} className="animate-spin" aria-hidden="true" />
            ) : saved ? (
              <Check size={11} aria-hidden="true" />
            ) : (
              <Bookmark size={11} aria-hidden="true" />
            )}
            {saving ? '保存中…' : saved ? '保存済み' : '設計メモに保存'}
          </button>
          <button
            type="button"
            onClick={() => setDecisionOpen(true)}
            disabled={!canPersist}
            title="この回答から、今後守るルールを決める"
            className="rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            決定にする
          </button>
          {canPersist ? (
            <Link
              href={`/artifacts?tab=tasks&messageId=${encodeURIComponent(message.id)}`}
              title="この回答をやることに分ける"
              className="rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
            >
              タスクに分解
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 disabled:cursor-not-allowed disabled:text-faint"
            >
              タスクに分解
            </button>
          )}
          {saved ? (
            <Link
              href={`/notes?project=${encodeURIComponent(projectId)}`}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-ink hover:underline"
            >
              メモ一覧を見る <ArrowRight size={11} aria-hidden="true" />
            </Link>
          ) : (
            <span className="text-[9px] text-muted">
              回答をそのまま設計メモとして保存します
            </span>
          )}
        </div>
      </div>
      {decisionOpen && canPersist ? (
        <AnswerSaveDialog
          mode="decision"
          sourceMessageId={message.id}
          content={message.content}
          expertLabel={agent.name}
          onClose={() => setDecisionOpen(false)}
        />
      ) : null}
    </article>
  );
}

function LiveAnswer({
  expertKey,
  agents,
  content,
  citations,
}: {
  expertKey: WorkspaceConversationExpert;
  agents: ChatAgentProgress[];
  content: string;
  citations: WorkspaceCitation[];
}) {
  const isTeam = expertKey === 'team';
  const agent = isTeam
    ? getWorkspaceAgent('pm_final')
    : getWorkspaceAgent(expertKey);
  return (
    <article
      aria-busy="true"
      className="rounded-card border border-line bg-surface shadow-card"
    >
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-chip text-[11px] font-bold text-surface',
            WORKSPACE_AGENT_COLOR_CLASS[agent.id],
          )}
          aria-hidden="true"
        >
          {agent.short}
        </span>
        <div>
          <h2 className="text-[13px] font-bold text-ink">
            {isTeam ? '5 体の専門 AI チーム' : `${agent.name} AI`}
          </h2>
          <p className="text-[9px] text-muted">回答を生成しています</p>
        </div>
        <Loader2 size={14} className="ml-auto animate-spin text-blue" aria-hidden="true" />
      </div>
      <div className="px-4 py-4">
        {isTeam ? (
          <>
            <MultiAgentStrip agents={agents} />
            {agents.length > 0 ? <DiscussionLog agents={agents} /> : null}
          </>
        ) : (
          <SingleAgentStrip
            agentId={expertKey}
            status="streaming"
            tokensIn={0}
            tokensOut={0}
            latencyMs={null}
          />
        )}
        <div className="mt-3">
          {content ? (
            <MarkdownContent
              content={content}
              citations={citations}
              activeCitation={null}
            />
          ) : (
            <p className="flex items-center gap-2 text-[11px] text-muted">
              <span className="size-1.5 animate-pulse rounded-full bg-blue" aria-hidden="true" />
              考えています…
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export function CoreWorkspace({
  projects,
  context,
  conversation,
  conversations,
  expertKey,
  mode,
  referenceKeys,
  initialMessages,
  themes,
  savedCounts,
  speedTurnCount,
}: {
  projects: WorkspaceContextProject[];
  context: WorkspaceContext;
  conversation: WorkspaceConversation;
  conversations: WorkspaceConversation[];
  expertKey: WorkspaceConversationExpert;
  mode: WorkspaceConversationMode;
  referenceKeys: WorkspaceConversationExpert[];
  initialMessages: WorkspaceChatMessage[];
  themes: DevelopmentTheme[];
  savedCounts: { notes: number; decisions: number; tasks: number };
  speedTurnCount: number;
}) {
  const [messages, setMessages] = useState<CoreMessage[]>(() =>
    initialMessages.map((message) => ({ ...message })),
  );
  const [creating, setCreating] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [deletingConversation, setDeletingConversation] =
    useState<WorkspaceConversation | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [themeList, setThemeList] = useState<DevelopmentTheme[]>(themes);
  const [proposalUpdating, setProposalUpdating] = useState(false);
  const [speedTurns, setSpeedTurns] = useState(speedTurnCount);
  const [selectedDecisionOption, setSelectedDecisionOption] = useState<string | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [input, setInput] = useState('');
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const themeSyncRef = useRef<string | null>(null);
  const proposalSyncRef = useRef(false);

  const syncProposal = useCallback(async () => {
    if (expertKey === 'team' || proposalSyncRef.current) return;
    proposalSyncRef.current = true;
    setProposalUpdating(true);
    try {
      const response = await fetch('/api/workspace/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: context.project.id,
          conversationId: conversation.id,
          expertKey,
        }),
      });
      if (!response.ok) return;
      const payload: unknown = await response.json();
      const next =
        typeof payload === 'object' && payload !== null
          ? (payload as { themes?: unknown }).themes
          : null;
      if (Array.isArray(next)) {
        setThemeList(next as DevelopmentTheme[]);
      }
    } catch {
      // The previous proposal remains until the next successful update.
    } finally {
      proposalSyncRef.current = false;
      setProposalUpdating(false);
    }
  }, [context.project.id, conversation.id, expertKey]);

  const handleFinish = useCallback(
    (result: ChatFinishResult) => {
      if (!result.content && !result.reasoning && result.agents.length === 0) {
        return;
      }
      setMessages((previous) => [
        ...previous,
        {
          id: result.messageId ?? `local-${Date.now()}`,
          conversationId: conversation.id,
          role: 'assistant',
          expertId: result.expertId,
          content: result.content,
          reasoning: result.reasoning || null,
          tokensIn:
            result.usage?.promptTokens ??
            result.agents.reduce((sum, agent) => sum + agent.tokensIn, 0),
          tokensOut:
            result.usage?.completionTokens ??
            result.agents.reduce((sum, agent) => sum + agent.tokensOut, 0),
          latencyMs: result.usage?.latencyMs ?? null,
          createdAt: new Date().toISOString(),
          mode: result.mode,
          agents: result.agents,
          citations: result.citations,
          coverage: result.coverage,
          localStatus: result.status,
        },
      ]);
      if (result.content.trim()) {
        void syncProposal();
      }
    },
    [conversation.id, syncProposal],
  );

  const chat = useChatStream({
    conversationId: conversation.id,
    projectId: context.project.id,
    expertId: expertKey === 'team' ? 'se' : expertKey,
    mode: expertKey === 'team' ? 'multi' : 'single',
    useRag: mode === 'project',
    speedMode: mode === 'speed',
    referenceExpertKeys: referenceKeys,
    onFinish: handleFinish,
  });

  const activeStepName =
    context.steps.find((step) => step.status === 'active')?.name ?? null;

  useEffect(() => {
    if (!activeStepName) return;
    if (themeList.length === 0) return;
    if (chat.isStreaming || themeBusy) return;
    if (
      themeList.every(
        (item) => item.stepName === activeStepName && item.nextDecision,
      )
    ) {
      return;
    }
    const key = `${context.project.id}:${activeStepName}`;
    if (themeSyncRef.current === key) return;
    themeSyncRef.current = key;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch('/api/workspace/themes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: context.project.id }),
        });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        if (cancelled) return;
        const next =
          typeof payload === 'object' && payload !== null
            ? (payload as { themes?: unknown }).themes
            : null;
        if (Array.isArray(next)) {
          setThemeList(next as DevelopmentTheme[]);
        }
      } catch {
        // Manual section and the next page load will retry.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeStepName, chat.isStreaming, context.project.id, themeBusy, themeList]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages, chat.content, chat.agents]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const root = document.getElementById('mobile-ai-drawer');
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    mobileCloseRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (query.matches) setMobileNavOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setDesktopSidebarOpen((open) => !open);
      return;
    }
    setMobileNavOpen((open) => !open);
  };

  const createNewConversation = async () => {
    if (chat.isStreaming || creating) return;
    setCreating(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: context.project.id,
          expertKey,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError('新しい会話を作成できませんでした');
        return;
      }
      const created =
        typeof payload === 'object' && payload !== null
          ? (payload as { conversation?: { id?: unknown } }).conversation
          : null;
      const id =
        created &&
        typeof created === 'object' &&
        typeof (created as { id?: unknown }).id === 'string'
          ? (created as { id: string }).id
          : null;
      if (!id) {
        setError('新しい会話を作成できませんでした');
        return;
      }
      router.push(
        workspaceHref(context.project.id, expertKey, mode, referenceKeys, id),
      );
    } catch {
      setError('新しい会話を作成できませんでした');
    } finally {
      setCreating(false);
    }
  };

  const startRename = (item: WorkspaceConversation) => {
    setRenamingId(item.id);
    setRenameTitle(item.title);
    setError(null);
  };

  const submitRename = async (id: string) => {
    const title = renameTitle.trim();
    if (!title || renaming) return;
    setRenaming(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/workspace/conversations/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: context.project.id,
            title,
          }),
        },
      );
      if (!response.ok) {
        setError('会話名を変更できませんでした');
        return;
      }
      setRenamingId(null);
      setNotice('会話名を変更しました');
      router.refresh();
    } catch {
      setError('会話名を変更できませんでした');
    } finally {
      setRenaming(false);
    }
  };

  const deleteSelectedConversation = async () => {
    if (!deletingConversation || deletingBusy) return;
    const target = deletingConversation;
    setDeletingBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/workspace/conversations/${encodeURIComponent(target.id)}?projectId=${encodeURIComponent(context.project.id)}`,
        { method: 'DELETE' },
      );
      if (!response.ok) {
        setError('会話を削除できませんでした');
        return;
      }
      setDeletingConversation(null);
      setNotice('会話を削除しました');
      if (target.id === conversation.id) {
        router.push(
          workspaceHref(context.project.id, expertKey, mode, referenceKeys),
        );
      } else {
        router.refresh();
      }
    } catch {
      setError('会話を削除できませんでした');
    } finally {
      setDeletingBusy(false);
    }
  };

  const continueWithPm = async () => {
    if (themeBusy || chat.isStreaming) return;
    setThemeBusy(true);
    setThemeError(null);
    try {
      const response = await fetch('/api/workspace/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: context.project.id,
          conversationId: conversation.id,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          typeof (payload as { error?: { message?: unknown } }).error?.message ===
            'string'
            ? (payload as { error: { message: string } }).error.message
            : '開発テーマを整理できませんでした';
        setThemeError(message);
        return;
      }
      router.push(
        workspaceHref(context.project.id, 'pm', mode, referenceKeys),
      );
    } catch {
      setThemeError('開発テーマを整理できませんでした');
    } finally {
      setThemeBusy(false);
    }
  };

  const sendMessage = (text: string) => {
    const value = text.trim();
    if (!value || chat.isStreaming) return;
    setError(null);
    setNotice(null);
    setLastSent(value);
    setInput('');
    if (speedMode) {
      setSpeedTurns((previous) => Math.min(previous + 1, 5));
    }
    setMessages((previous) => [
      ...previous,
      {
        id: `local-user-${Date.now()}`,
        conversationId: conversation.id,
        role: 'user',
        expertId: null,
        content: value,
        reasoning: null,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    void chat.send(value);
  };

  const saveNote = async (message: CoreMessage) => {
    if (saved[message.id] || savingId) return;
    setSavingId(message.id);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch('/api/workspace/artifacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: noteTitle(message.content),
          kind: 'note',
          content: message.content,
          sourceMessageId: isUuid(message.id) ? message.id : null,
        }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const messageText =
          typeof payload === 'object' &&
          payload !== null &&
          typeof (payload as { error?: { message?: unknown } }).error?.message ===
            'string'
            ? (payload as { error: { message: string } }).error.message
            : '設計メモを保存できませんでした';
        setError(messageText);
        return;
      }
      setSaved((previous) => ({ ...previous, [message.id]: true }));
      setNotice('設計メモに保存しました。');
      router.refresh();
    } catch {
      setError('設計メモを保存できませんでした');
    } finally {
      setSavingId(null);
    }
  };

  const isTeam = expertKey === 'team';
  const currentExpert = isTeam ? null : getWorkspaceAgent(expertKey);
  const themeByExpert = new Map(
    themeList.map((item) => [item.expertKey, item]),
  );
  const currentTheme =
    !isTeam && currentExpert
      ? themeByExpert.get(currentExpert.id as DevelopmentTheme['expertKey'])
      : undefined;
  const opening = currentTheme
    ? {
        greeting:
          currentTheme.greeting ??
          `${expertLabel(expertKey)}だよ。まずはこのテーマを一緒に進めよう。`,
        decision:
          currentTheme.decision ?? 'このテーマで最初に決めることを整理しよう。',
        nextDecision: currentTheme.nextDecision ?? null,
      }
    : null;
  const hasTeamAnswer = messages.some((message) => message.role === 'assistant');
  const speedMode = mode === 'speed';
  const speedLimitReached = speedMode && speedTurns >= 5;
  const nextExpert = !isTeam ? NEXT_EXPERT[expertKey] : undefined;
  const canSend = Boolean(input.trim()) && !chat.isStreaming && !speedLimitReached;
  const notesHref = `/notes?project=${encodeURIComponent(context.project.id)}`;
  const pmProceedCard = isTeam && hasTeamAnswer ? (
    <section className="rounded-card border border-blue/30 bg-blue-soft p-3">
      <p className="text-[11px] font-semibold text-blue-ink">
        5体チームの相談がまとまったら
      </p>
      <p className="mt-0.5 text-[10px] leading-[1.7] text-ink-2">
        各専門AIの開発テーマを整理して、PM AIとの開発に進みます。
      </p>
      <button
        type="button"
        onClick={() => void continueWithPm()}
        disabled={themeBusy || chat.isStreaming}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[11px] font-semibold text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:opacity-60"
      >
        {themeBusy ? (
          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
        ) : (
          <ArrowRight size={13} aria-hidden="true" />
        )}
        {themeBusy ? 'テーマを整理中…' : 'PM AIとの開発に進む'}
      </button>
      {themeError ? (
        <p role="alert" className="mt-2 rounded-panel bg-rose-soft px-3 py-2 text-[10px] text-rose">
          {themeError}
        </p>
      ) : null}
    </section>
  ) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#core-main" />
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2" aria-label="AIvengers ホーム">
            <span className="flex size-8 items-center justify-center rounded-button bg-blue text-surface">
              <Users size={16} aria-hidden="true" />
            </span>
            <span className="text-[15px] font-bold tracking-tight">AIvengers</span>
          </Link>
          <span className="text-faint">/</span>
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-[13px] font-semibold text-ink"
              title={context.project.name}
            >
              {context.project.name}
            </p>
            <p className="truncate text-[10px] text-muted">
              {expertLabel(expertKey)} ・{' '}
              {context.steps.find((step) => step.status === 'active')?.name ?? '要件定義'}
            </p>
          </div>
          <Link
            href="/"
            title="プロジェクト一覧へ戻る"
            className="inline-flex items-center gap-1 rounded-button border border-amber/30 bg-amber-soft px-2.5 py-1.5 text-[10px] font-semibold text-amber hover:border-amber/50 hover:bg-amber/10"
          >
            <ArrowLeft size={12} aria-hidden="true" />
            開発室から抜ける
          </Link>
          <button
            type="button"
            onClick={() => void createNewConversation()}
            disabled={chat.isStreaming || creating}
            className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            {creating ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <Plus size={12} aria-hidden="true" />
            )}
            新しい会話
          </button>
          <details className="relative">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2">
              <History size={12} aria-hidden="true" />
              履歴
            </summary>
            <div className="absolute right-0 z-30 mt-1 w-64 rounded-panel border border-line bg-surface p-1.5 shadow-pop">
              <p className="px-2 py-1 text-[9px] text-muted">
                {expertLabel(expertKey)} の会話
              </p>
              <ul className="max-h-72 space-y-0.5 overflow-y-auto">
                {conversations.map((item) => (
                  <li key={item.id}>
                    {renamingId === item.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submitRename(item.id);
                        }}
                        className="flex items-center gap-1 rounded px-1 py-1"
                      >
                        <input
                          value={renameTitle}
                          onChange={(event) => setRenameTitle(event.target.value)}
                          maxLength={80}
                          autoFocus
                          aria-label="会話名"
                          className="min-w-0 flex-1 rounded-button border border-blue bg-surface px-2 py-1 text-[10px] text-ink outline-none"
                        />
                        <button
                          type="submit"
                          disabled={renaming || !renameTitle.trim()}
                          aria-label="会話名を保存"
                          className="inline-flex size-6 items-center justify-center rounded text-blue-ink hover:bg-blue-soft disabled:text-faint"
                        >
                          <Check size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          aria-label="名前変更をキャンセル"
                          className="inline-flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2"
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      </form>
                    ) : (
                      <div
                        className={cn(
                          'flex items-start gap-0.5 rounded',
                          item.id === conversation.id
                            ? 'bg-blue-soft'
                            : 'hover:bg-surface-2',
                        )}
                      >
                        <Link
                          href={workspaceHref(
                            context.project.id,
                            expertKey,
                            mode,
                            referenceKeys,
                            item.id,
                          )}
                          aria-current={
                            item.id === conversation.id ? 'page' : undefined
                          }
                          className="min-w-0 flex-1 rounded px-2 py-1.5 text-[10px]"
                        >
                          <span
                            className={cn(
                              'block truncate',
                              item.id === conversation.id
                                ? 'text-blue-ink'
                                : 'text-ink-2',
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="mt-0.5 block text-[8px] text-muted">
                            {DATE_FORMATTER.format(new Date(item.updatedAt))}
                          </span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => startRename(item)}
                          disabled={chat.isStreaming}
                          aria-label={`${item.title} の名前を変更`}
                          title="名前を変更"
                          className="mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink-2 disabled:opacity-40"
                        >
                          <Pencil size={11} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingConversation(item)}
                          disabled={chat.isStreaming}
                          aria-label={`${item.title} を削除`}
                          title="削除"
                          className="mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted hover:bg-rose-soft hover:text-rose disabled:opacity-40"
                        >
                          <Trash2 size={11} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </details>
          <button
            type="button"
            onClick={() => window.location.reload()}
            disabled={chat.isStreaming}
            title="他のPCの更新を反映"
            aria-label="最新の状態に更新"
            className="inline-flex items-center gap-1 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-faint"
          >
            <RefreshCw size={12} aria-hidden="true" />
            更新
          </button>
          <div className="flex items-center gap-0.5 rounded-panel border border-line bg-surface-2 p-0.5">
            <Link
              href={workspaceHref(context.project.id, expertKey, 'project', referenceKeys, conversation.id)}
              aria-current={mode === 'project' ? 'page' : undefined}
              className={cn(
                'rounded-button px-2 py-1 text-[10px] font-medium',
                mode === 'project'
                  ? 'bg-surface text-blue-ink shadow-card'
                  : 'text-muted',
              )}
            >
              資料に基づく
            </Link>
            <Link
              href={workspaceHref(context.project.id, expertKey, 'free', referenceKeys, conversation.id)}
              aria-current={mode === 'free' ? 'page' : undefined}
              className={cn(
                'rounded-button px-2 py-1 text-[10px] font-medium',
                mode === 'free'
                  ? 'bg-surface text-amber shadow-card'
                  : 'text-muted',
              )}
            >
              自由に発想
            </Link>
            <Link
              href={workspaceHref(context.project.id, expertKey, 'speed', referenceKeys, conversation.id)}
              aria-current={mode === 'speed' ? 'page' : undefined}
              className={cn(
                'rounded-button px-2 py-1 text-[10px] font-medium',
                mode === 'speed'
                  ? 'bg-surface text-violet shadow-card'
                  : 'text-muted',
              )}
            >
              スピード開発
            </Link>
          </div>
          <Link
            href={notesHref}
            className="inline-flex items-center gap-1.5 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[10px] font-medium text-ink-2 hover:bg-surface-2"
          >
            <Bookmark size={12} aria-hidden="true" />
            設計メモ
          </Link>
          <Link
            href={`/projects/${encodeURIComponent(context.project.id)}/settings`}
            aria-label="プロジェクト設定"
            title="プロジェクト設定"
            className="inline-flex size-7 items-center justify-center rounded-button border border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink-2"
          >
            <Settings size={13} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-5 px-4 py-4 sm:px-6">
        {desktopSidebarOpen ? (
          <aside className="hidden w-48 shrink-0 self-start lg:sticky lg:top-[72px] lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            <ProjectTabs
            projects={projects}
            projectId={context.project.id}
            expertKey={expertKey}
            mode={mode}
            referenceKeys={referenceKeys}
          />
            <ExpertTabs
              projectId={context.project.id}
              expertKey={expertKey}
              mode={mode}
              referenceKeys={referenceKeys}
            />
          </aside>
        ) : null}

        <div className="min-w-0 flex-1">
          <div className="sticky top-16 z-10 -mx-4 mb-3 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSidebar}
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-ai-drawer"
                className="inline-flex items-center gap-1.5 rounded-button border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink-2 shadow-card hover:bg-surface-2"
              >
                <PanelLeft size={14} aria-hidden="true" />
                <span className="lg:hidden">AIを切り替え</span>
                <span className="hidden lg:inline">
                  {desktopSidebarOpen ? '左タブを隠す' : '左タブを表示'}
                </span>
              </button>

              {!isTeam ? (
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-panel border border-blue/20 bg-surface px-2 py-1.5 shadow-card">
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-surface ring-2 ring-blue-soft',
                      WORKSPACE_AGENT_COLOR_CLASS[currentExpert!.id],
                    )}
                    aria-hidden="true"
                  >
                    {currentExpert!.short}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.08em] text-muted">
                      {expertLabel(expertKey)} の開発テーマ
                    </p>
                    <p
                      title={currentTheme?.theme ?? undefined}
                      className={cn(
                        'break-words text-[14px] leading-[1.6]',
                        currentTheme?.theme ? 'font-semibold text-ink' : 'text-muted',
                      )}
                    >
                      {currentTheme?.theme ??
                        'まだテーマがありません。5体チームで相談して「PM AIとの開発に進む」を押してください。'}
                    </p>
                  </div>
                </div>
              ) : (
                <span className="truncate text-[10px] text-muted">
                  現在: {expertLabel(expertKey)}
                </span>
              )}
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-chip text-[11px] font-bold text-surface',
                isTeam
                  ? 'bg-blue'
                  : WORKSPACE_AGENT_COLOR_CLASS[currentExpert!.id],
              )}
              aria-hidden="true"
            >
              {isTeam ? <Users size={14} /> : currentExpert!.short}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[16px] font-bold text-ink">
                {expertLabel(expertKey)}
              </h1>
              <p className="text-[10px] text-muted">
                {isTeam
                  ? 'PM・SE・UI/UX・DB・QA が順に検討します'
                  : 'この専門 AI との会話だけを表示しています'}
              </p>
            </div>
            <ReferenceSelector
              projectId={context.project.id}
              conversationId={conversation.id}
              expertKey={expertKey}
              mode={mode}
              referenceKeys={referenceKeys}
              disabled={chat.isStreaming}
            />
            <div className="flex flex-wrap items-center gap-1 text-[9px]">
              <span className="text-muted">参照中:</span>
              {referenceKeys.length === 0 ? (
                <span className="text-muted">なし</span>
              ) : (
                referenceKeys.map((key) => (
                  <span
                    key={key}
                    className="rounded-chip bg-blue-soft px-1.5 py-0.5 font-medium text-blue-ink"
                  >
                    {expertLabel(key)}
                  </span>
                ))
              )}
            </div>
          </div>

          <main
            id="core-main"
            tabIndex={-1}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            {messages.length === 0 && !chat.isStreaming ? (
              <EmptyWorkspace expertKey={expertKey} />
            ) : null}

            {messages.map((message) =>
              message.role === 'user' ? (
                <UserBubble key={message.id} message={message} />
              ) : (
                <AnswerBlock
                  key={message.id}
                  message={message}
                  projectId={context.project.id}
                  onSave={(target) => void saveNote(target)}
                  saving={savingId === message.id}
                  saved={Boolean(saved[message.id])}
                />
              ),
            )}

            {chat.isStreaming ? (
              <LiveAnswer
                expertKey={expertKey}
                agents={chat.agents}
                content={chat.content}
                citations={chat.citations}
              />
            ) : null}

            {pmProceedCard ? (
              <div className="xl:hidden">{pmProceedCard}</div>
            ) : null}

            <div ref={endRef} />
          </main>
        </div>

        <aside className="hidden w-64 shrink-0 self-start xl:sticky xl:top-[72px] xl:block">
          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-[10px] font-bold text-ink">現在の進行ステータス</h2>
            <dl className="mt-3 space-y-2.5 text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">現在工程</dt>
                <dd className="font-medium text-blue-ink">
                  {context.steps.find((step) => step.status === 'active')?.name ?? '未設定'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">担当 AI</dt>
                <dd className="font-medium text-blue-ink">{expertLabel(expertKey)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">参照モード</dt>
                <dd className="font-medium text-ink-2">
                  {mode === 'project'
                    ? '資料参照'
                    : mode === 'speed'
                      ? 'スピード開発'
                      : '自由'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">参照資料</dt>
                <dd className="font-medium text-ink-2">{context.documents.length} 件</dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-line pt-2 text-[8px] leading-[1.7] text-muted">
              工程が変わると、AIの提案と次に決めることを自動で作り直します。
            </p>
          </section>


          <section className="mt-3 rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] font-bold text-ink">保存した内容</h2>
              <Link href="/artifacts" className="text-[9px] font-medium text-blue-ink hover:underline">
                一覧表示
              </Link>
            </div>
            <p className="mt-1 text-[9px] leading-[1.6] text-muted">
              会話から保存した設計メモ・決定事項・タスクです。
            </p>
            <ul className="mt-2 space-y-1 text-[10px]">
              <li>
                <Link
                  href={notesHref}
                  className="flex items-center justify-between gap-2 rounded-button border border-line bg-surface-2 px-2.5 py-2 text-ink-2 hover:border-blue/50"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">設計メモ</span>
                    <span className="mt-0.5 block text-[8px] text-muted">回答を残すメモ</span>
                  </span>
                  <span className="shrink-0 text-[9px] text-muted">
                    {savedCounts.notes} 件
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  href="/artifacts?tab=decisions"
                  className="flex items-center justify-between gap-2 rounded-button border border-line bg-surface-2 px-2.5 py-2 text-ink-2 hover:border-blue/50"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">決定事項</span>
                    <span className="mt-0.5 block text-[8px] text-muted">今後守るルール</span>
                  </span>
                  <span className="shrink-0 text-[9px] text-muted">
                    {savedCounts.decisions} 件
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  href="/artifacts?tab=tasks"
                  className="flex items-center justify-between gap-2 rounded-button border border-line bg-surface-2 px-2.5 py-2 text-ink-2 hover:border-blue/50"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">タスク</span>
                    <span className="mt-0.5 block text-[8px] text-muted">やることを分けたもの</span>
                  </span>
                  <span className="shrink-0 text-[9px] text-muted">
                    {savedCounts.tasks} 件
                  </span>
                </Link>
              </li>
            </ul>
          </section>
          {pmProceedCard ? (
            <div className="mt-3">{pmProceedCard}</div>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(deletingConversation)}
        title="会話を削除しますか？"
        description={`「${deletingConversation?.title ?? ''}」のメッセージと実行履歴を削除します。元に戻せません。`}
        confirmLabel="削除する"
        busy={deletingBusy}
        onConfirm={() => void deleteSelectedConversation()}
        onCancel={() => {
          if (!deletingBusy) setDeletingConversation(null);
        }}
      />

      <div
        className={cn(
          'fixed inset-0 z-40 bg-ink/30 backdrop-blur-[1px] transition-opacity duration-300 lg:hidden',
          mobileNavOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        aria-hidden="true"
        onClick={() => setMobileNavOpen(false)}
      />
      <div
        id="mobile-ai-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="プロジェクトとAIの切り替え"
        aria-hidden={!mobileNavOpen}
        inert={!mobileNavOpen}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col overflow-y-auto border-r border-line bg-paper p-3 shadow-pop transition-transform duration-300 ease-out lg:hidden',
          mobileNavOpen
            ? 'translate-x-0'
            : 'pointer-events-none -translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-1 py-1">
          <div>
            <p className="text-[9px] font-semibold tracking-[0.12em] text-muted">
              SWITCH AI
            </p>
            <p className="text-[14px] font-bold text-ink">相談相手を切り替え</p>
          </div>
          <button
            ref={mobileCloseRef}
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="閉じる"
            className="inline-flex size-8 items-center justify-center rounded-button border border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink-2"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div onClick={() => setMobileNavOpen(false)}>
          <ProjectTabs
            projects={projects}
            projectId={context.project.id}
            expertKey={expertKey}
            mode={mode}
            referenceKeys={referenceKeys}
          />
          <ExpertTabs
            projectId={context.project.id}
            expertKey={expertKey}
            mode={mode}
            referenceKeys={referenceKeys}
          />
        </div>
      </div>

      <footer className="sticky bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto w-full max-w-7xl px-4 py-3 sm:px-6">
          {error ? (
            <div role="alert" className="mb-2 rounded-panel border border-rose/30 bg-rose-soft px-3 py-2 text-[11px] text-rose">
              {error}
              {lastSent ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    void chat.retry();
                  }}
                  className="ml-2 font-medium underline"
                >
                  再試行
                </button>
              ) : null}
            </div>
          ) : null}
          {notice ? (
            <p role="status" className="mb-2 rounded-panel border border-teal/30 bg-teal-soft px-3 py-2 text-[11px] text-teal">
              {notice}
            </p>
          ) : null}

          {!isTeam && opening ? (
            <section
              aria-label={`${expertLabel(expertKey)} AI からの提案`}
              className="mb-2 flex items-start gap-2 rounded-panel border border-blue/20 bg-surface px-2.5 py-2 shadow-card"
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-surface ring-2 ring-blue-soft',
                  WORKSPACE_AGENT_COLOR_CLASS[currentExpert!.id],
                )}
                aria-hidden="true"
              >
                {currentExpert!.short}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-semibold text-muted">
                  {expertLabel(expertKey)} AI から
                </p>
                <p className="text-[11px] leading-[1.6] text-ink">
                  {opening.greeting}
                </p>
                <div className="mt-1 text-[10px] leading-[1.5] text-ink-2">
                  <span className="font-semibold text-amber">まずは: </span>
                  {opening.decision}
                </div>
                {currentTheme?.decisionOptions.length ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="text-[9px] font-semibold text-muted">
                      案から選ぶ:
                    </span>
                    {currentTheme.decisionOptions.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selectedDecisionOption === option}
                        onClick={() => {
                          setSelectedDecisionOption(option);
                          setInput(`${option}で進めます。`);
                          requestAnimationFrame(() =>
                            document.getElementById('core-question')?.focus(),
                          );
                        }}
                        className={cn(
                          'rounded-chip border px-2 py-0.5 text-[10px] font-medium',
                          selectedDecisionOption === option
                            ? 'border-blue bg-blue-soft text-blue-ink'
                            : 'border-line bg-surface-2 text-ink-2 hover:border-blue/50',
                        )}
                      >
                        {option}
                      </button>
                    ))}
                    <span className="text-[8px] text-muted">
                      選ぶと入力欄に入ります
                    </span>
                  </div>
                ) : null}
                {opening.nextDecision ? (
                  <div className="mt-1 text-[10px] leading-[1.5] text-ink-2">
                    <span className="font-semibold text-blue-ink">次は: </span>
                    {opening.nextDecision}
                  </div>
                ) : null}
                {(currentTheme?.readyForNext || speedLimitReached) && nextExpert && !chat.isStreaming ? (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        workspaceHref(
                          context.project.id,
                          nextExpert,
                          mode,
                          referenceKeys,
                        ),
                      )
                    }
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[11px] font-semibold text-surface hover:bg-blue-ink"
                  >
                    次のAIに進む: {expertLabel(nextExpert)}
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                ) : null}
                {currentTheme &&
                nextExpert &&
                !currentTheme.readyForNext &&
                !proposalUpdating ? (
                  <p className="mt-1 text-[8px] leading-[1.5] text-muted">
                    このAIでの決めることがまとまると、次のAIへ進むボタンが表示されます。
                  </p>
                ) : null}
                {proposalUpdating ? (
                  <p className="mt-1 flex items-center gap-1 text-[8px] text-muted">
                    <Loader2 size={10} className="animate-spin" aria-hidden="true" />
                    最新の応答から提案を更新中…
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}

          {speedMode ? (
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px]">
              <span className="font-semibold text-violet">スピード開発</span>
              <span className="font-mono text-muted">
                やりとり {Math.min(speedTurns, 5)} / 5
              </span>
              {speedLimitReached ? (
                <span className="text-rose">
                  上限です。次のAIへ進んでください。
                </span>
              ) : (
                <span className="text-muted">
                  AIが仮決定して進めます
                </span>
              )}
            </div>
          ) : null}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(input);
            }}
          >
            <div className="rounded-panel border border-line bg-surface-2 p-2 focus-within:border-blue">
              <label htmlFor="core-question" className="sr-only">
                質問
              </label>
              <textarea
                id="core-question"
                rows={2}
                value={input}
                maxLength={4000}
                disabled={chat.isStreaming || speedLimitReached}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={
                  speedLimitReached
                    ? 'スピード開発のやりとりは5回で終了しました。次のAIへ進んでください。'
                    : isTeam
                      ? '仕様について、5 体の専門 AI に相談する'
                      : speedMode
                        ? 'スピード開発: AIが仮決定して進めます'
                        : `${currentExpert?.name ?? ''} AI に質問する`
                }
                className="block w-full resize-none bg-transparent px-1 py-0.5 text-[13px] leading-[1.9] text-ink placeholder:text-faint disabled:cursor-not-allowed disabled:text-faint"
              />
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-[9px] text-muted">
                  {input.length} / 4000
                </span>
                {chat.isStreaming ? (
                  <button
                    type="button"
                    onClick={chat.stop}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-rose px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-rose/90"
                  >
                    <Square size={11} aria-hidden="true" />
                    停止
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSend}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
                  >
                    <Send size={12} aria-hidden="true" />
                    送信
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </footer>
    </div>
  );
}
