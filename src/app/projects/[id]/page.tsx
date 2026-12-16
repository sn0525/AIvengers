import { connection } from 'next/server';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { CoreWorkspace } from '@/components/core/CoreWorkspace';
import { SkipLink } from '@/components/workspace/SkipLink';
import {
  countSpeedUserMessages,
  createConversation,
  getConversationForExpert,
  listConversations,
  listMessages,
} from '@/lib/workspace/chat-repository';
import {
  getWorkspaceContext,
  listWorkspaceProjects,
} from '@/lib/workspace/repository';
import type {
  WorkspaceConversationExpert,
  WorkspaceConversationMode,
} from '@/lib/workspace/chat-types';
import { listDevelopmentThemes } from '@/lib/workspace/themes';
import { listArtifacts } from '@/lib/workspace/artifacts-repository';
import { listTickets } from '@/lib/workspace/tickets-repository';

function EmptyProject() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#empty-main" />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-2 px-4 py-3 sm:px-6">
          <span className="flex size-8 items-center justify-center rounded-button bg-blue text-surface">
            <Users size={16} aria-hidden="true" />
          </span>
          <span className="text-[15px] font-bold tracking-tight">AIvengers</span>
        </div>
      </header>
      <main
        id="empty-main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-12"
      >
        <div className="w-full rounded-card border border-line bg-surface p-6 text-center shadow-card">
          <h1 className="text-[20px] font-bold text-ink">
            プロジェクトがありません
          </h1>
          <p className="mt-2 text-[12.5px] leading-[1.9] text-muted">
            研究用のプロジェクトと資料を作成するため、ターミナルで次を実行してください。
          </p>
          <code className="mt-3 inline-block rounded-chip border border-line bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-ink-2">
            npm run db:seed:workspace
          </code>
          <p className="mt-3 text-[10px] text-muted">
            実行後にページを再読み込みしてください。
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface"
          >
            再読み込み
          </Link>
        </div>
      </main>
    </div>
  );
}

const EXPERT_KEYS: readonly WorkspaceConversationExpert[] = [
  'team',
  'pm',
  'se',
  'uiux',
  'db',
  'qa',
];

function parseExpertKey(value: string | undefined): WorkspaceConversationExpert {
  return EXPERT_KEYS.includes(value as WorkspaceConversationExpert)
    ? (value as WorkspaceConversationExpert)
    : 'team';
}

const REFERENCE_KEYS: readonly WorkspaceConversationExpert[] = [
  'team',
  'pm',
  'se',
  'uiux',
  'db',
  'qa',
];

function parseReferenceKeys(
  value: string | undefined,
  currentExpert: WorkspaceConversationExpert,
): WorkspaceConversationExpert[] {
  if (value === 'none') return [];
  const keys =
    value === undefined || value === '' ? [] : value.split(',');
  return Array.from(
    new Set(
      keys.filter(
        (key): key is WorkspaceConversationExpert =>
          REFERENCE_KEYS.includes(key as WorkspaceConversationExpert) &&
          key !== currentExpert,
      ),
    ),
  );
}

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    expert?: string;
    mode?: string;
    ref?: string;
    conversation?: string;
  }>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const projects = await listWorkspaceProjects();
  if (projects.length === 0) return <EmptyProject />;

  const selectedProject = projects.find((project) => project.id === id);
  if (!selectedProject) return <EmptyProject />;
  const expertKey = parseExpertKey(query.expert);
  const mode: WorkspaceConversationMode =
    query.mode === 'project'
      ? 'project'
      : query.mode === 'speed'
        ? 'speed'
        : 'free';
  const referenceKeys = parseReferenceKeys(query.ref, expertKey);
  const context = await getWorkspaceContext(selectedProject.id);
  if (!context) return <EmptyProject />;

  const conversations = await listConversations(context.project.id, expertKey);
  let conversation = query.conversation
    ? await getConversationForExpert(
        query.conversation,
        context.project.id,
        expertKey,
      )
    : null;
  if (!conversation) {
    conversation = conversations[0] ?? null;
  }
  if (!conversation) {
    conversation = await createConversation(context.project.id, expertKey);
    conversations.unshift(conversation);
  }

  const [initialMessages, themes, artifacts, tickets, speedTurnCount] =
    await Promise.all([
      listMessages(conversation.id),
      listDevelopmentThemes(context.project.id),
      listArtifacts(context.project.id),
      listTickets(context.project.id),
      countSpeedUserMessages(context.project.id, expertKey),
    ]);
  const savedCounts = {
    notes: artifacts.filter((artifact) => artifact.kind === 'note').length,
    decisions: context.decisions.length,
    tasks: tickets.length,
  };
  return (
    <CoreWorkspace
      key={`${conversation.id}:${mode}`}
      projects={projects}
      context={context}
      conversation={conversation}
      conversations={conversations}
      expertKey={expertKey}
      mode={mode}
      referenceKeys={referenceKeys}
      initialMessages={initialMessages}
      themes={themes}
      savedCounts={savedCounts}
      speedTurnCount={speedTurnCount}
    />
  );
}
