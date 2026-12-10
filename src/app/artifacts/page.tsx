import { connection } from 'next/server';
import { ArtifactsWorkspace } from '@/components/workspace/ArtifactsWorkspace';
import { SkipLink } from '@/components/workspace/SkipLink';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import type {
  SavedTicket,
  TaskSource,
} from '@/components/workspace/TaskWorkspace';
import { listArtifacts } from '@/lib/workspace/artifacts-repository';
import type { WorkspaceArtifact } from '@/lib/workspace/artifacts-repository';
import {
  getNextDecisionCode,
  listDecisions,
} from '@/lib/workspace/decisions-repository';
import type { WorkspaceDecisionRecord } from '@/lib/workspace/decisions-repository';
import {
  getOrCreateConversation,
  listMessages,
} from '@/lib/workspace/chat-repository';
import { getWorkspaceContext } from '@/lib/workspace/repository';
import { listTickets } from '@/lib/workspace/tickets-repository';

export const metadata = {
  title: '成果物・決定事項 | AIvengers',
};

type ArtifactTab = 'artifacts' | 'decisions' | 'tasks';

function parseTab(value: string | undefined): ArtifactTab {
  return value === 'decisions' || value === 'tasks' ? value : 'artifacts';
}

export default async function ArtifactsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; messageId?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const context = await getWorkspaceContext();

  let artifacts: WorkspaceArtifact[] = [];
  let decisions: WorkspaceDecisionRecord[] = [];
  let nextCode = 'D-01';
  let taskSources: TaskSource[] = [];
  let initialTickets: SavedTicket[] = [];

  if (context) {
    const [artifactRows, decisionRows, code, ticketRows] = await Promise.all([
      listArtifacts(context.project.id),
      listDecisions(context.project.id),
      getNextDecisionCode(context.project.id),
      listTickets(context.project.id),
    ]);
    artifacts = artifactRows;
    decisions = decisionRows;
    nextCode = code;
    initialTickets = ticketRows.map((ticket) => ({
      id: ticket.id,
      sourceMessageId: ticket.sourceMessageId,
      ordinal: ticket.ordinal,
      title: ticket.title,
      purpose: ticket.purpose,
      tasks: ticket.tasks,
      done_when: ticket.done_when,
      priority: ticket.priority,
      estimate_hours: ticket.estimate_hours,
      createdAt: ticket.createdAt,
    }));

    const conversation = await getOrCreateConversation(context.project.id);
    const messages = await listMessages(conversation.id);
    taskSources = messages
      .filter((message) => message.role === 'assistant')
      .slice(-20)
      .reverse()
      .map((message) => ({
        id: message.id,
        expertId: message.expertId,
        createdAt: message.createdAt,
      }));
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#artifacts-main" />
      <WorkspacePageHeader
        current="artifacts"
        title="成果物・決定事項"
        description="対話から生まれた資産を編集・再利用します"
      />
      <main id="artifacts-main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
        <ArtifactsWorkspace
          initialArtifacts={artifacts}
          initialDecisions={decisions}
          initialNextCode={nextCode}
          taskSources={taskSources}
          initialTickets={initialTickets}
          initialTab={parseTab(params.tab)}
          initialMessageId={params.messageId}
        />
      </main>
    </div>
  );
}
