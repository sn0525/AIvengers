'use client';

import { FolderPlus } from 'lucide-react';
import type { WorkspaceContext } from '@/lib/workspace/repository';
import type {
  WorkspaceChatMessage,
  WorkspaceConversation,
} from '@/lib/workspace/chat-types';
import { ChatWorkspace } from './ChatWorkspace';

function EmptyProjectState({
  conversationMissing = false,
}: {
  conversationMissing?: boolean;
}) {
  return (
    <section
      aria-labelledby="empty-project-heading"
      className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-10 sm:px-6"
    >
      <div className="w-full max-w-[560px] rounded-card border border-line bg-surface p-5 text-center shadow-card sm:p-7">
        <span
          className="mx-auto flex size-10 items-center justify-center rounded-button bg-blue-soft text-blue"
          aria-hidden="true"
        >
          <FolderPlus size={18} />
        </span>
        <h1
          id="empty-project-heading"
          className="mt-3 text-[19px] font-bold leading-[1.4] text-ink"
        >
          {conversationMissing
            ? '会話を開始できませんでした'
            : 'プロジェクトがありません'}
        </h1>
        {conversationMissing ? (
          <p className="mt-2 text-[12.5px] leading-[1.9] text-muted">
            ページを再読み込みしてください。
          </p>
        ) : (
          <>
            <p className="mt-2 text-[12.5px] leading-[1.9] text-muted">
              研究用のプロジェクトを作成するには、ターミナルで次のコマンドを実行してください。
            </p>
            <code className="mt-3 inline-block max-w-full rounded-chip border border-line bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-ink-2">
              npm run db:seed:workspace
            </code>
            <p className="mt-2 text-[10px] text-muted">
              実行後にページを再読み込みしてください。
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export function ChatPanel({
  context,
  conversation,
  initialMessages,
}: {
  context: WorkspaceContext | null;
  conversation: WorkspaceConversation | null;
  initialMessages: WorkspaceChatMessage[];
}) {
  if (!context) {
    return <EmptyProjectState />;
  }
  if (!conversation) {
    return <EmptyProjectState conversationMissing />;
  }
  return (
    <ChatWorkspace
      context={context}
      conversation={conversation}
      initialMessages={initialMessages}
    />
  );
}
