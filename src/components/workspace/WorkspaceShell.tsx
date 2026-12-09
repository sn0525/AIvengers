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
import { SkipLink } from "./SkipLink";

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
        <SkipLink href="#workspace-main" />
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
            tabIndex={-1}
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
