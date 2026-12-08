import type { WorkspaceContext } from "@/lib/workspace/repository";
import type {
  WorkspaceChatMessage,
  WorkspaceConversation,
} from "@/lib/workspace/chat-types";
import { ChatPanel } from "./ChatPanel";
import { ContextPanel } from "./ContextPanel";
import { DrawerPanel } from "./DrawerPanel";
import { LeftRail } from "./LeftRail";
import { StatusBar } from "./StatusBar";
import { TopBar } from "./TopBar";
import { WorkspaceDrawerProvider } from "./WorkspaceDrawerProvider";
import { WorkspaceModeProvider } from "./WorkspaceModeProvider";
import { WorkspaceAnswerProvider } from "./WorkspaceAnswerProvider";

export function WorkspaceShell({
  context,
  conversation,
  initialMessages,
}: {
  context: WorkspaceContext | null;
  conversation: WorkspaceConversation | null;
  initialMessages: WorkspaceChatMessage[];
}) {
  return (
    <WorkspaceModeProvider>
      <WorkspaceAnswerProvider>
        <WorkspaceDrawerProvider>
          <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-paper text-ink">
        <a
          href="#workspace-main"
          className="absolute left-3 top-2 z-50 -translate-y-20 rounded-button bg-blue px-3 py-2 text-[11px] font-medium text-surface shadow-pop transition-transform focus:translate-y-0"
        >
          本文へスキップ
        </a>
        <TopBar
          context={context}
          conversationTitle={conversation?.title ?? "ワークスペース"}
        />
        <div className="flex min-h-0 flex-1">
          <DrawerPanel
            side="left"
            id="workspace-left-panel"
            label="左パネル"
          >
            <LeftRail context={context} />
          </DrawerPanel>
          <main
            id="workspace-main"
            className="flex min-h-0 min-w-0 flex-1 flex-col bg-paper"
          >
            <ChatPanel
              context={context}
              conversation={conversation}
              initialMessages={initialMessages}
            />
          </main>
          <DrawerPanel
            side="right"
            id="workspace-right-panel"
            label="右パネル"
          >
            <ContextPanel context={context} />
          </DrawerPanel>
        </div>
        <StatusBar conversationId={conversation?.id ?? null} />
        </div>
        </WorkspaceDrawerProvider>
      </WorkspaceAnswerProvider>
    </WorkspaceModeProvider>
  );
}
