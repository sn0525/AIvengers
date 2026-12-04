import { ChatPanel } from "./ChatPanel";
import { ContextPanel } from "./ContextPanel";
import { LeftRail } from "./LeftRail";
import { StatusBar } from "./StatusBar";
import { TopBar } from "./TopBar";

export function WorkspaceShell() {
  return (
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-paper text-ink">
      <a
        href="#workspace-main"
        className="absolute left-3 top-2 z-50 -translate-y-20 rounded-button bg-blue px-3 py-2 text-[11px] font-medium text-surface shadow-pop transition-transform focus:translate-y-0"
      >
        本文へスキップ
      </a>
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <LeftRail />
        <main
          id="workspace-main"
          className="flex min-h-0 min-w-[600px] flex-1 flex-col bg-paper"
        >
          <ChatPanel />
        </main>
        <ContextPanel />
      </div>
      <StatusBar />
    </div>
  );
}
