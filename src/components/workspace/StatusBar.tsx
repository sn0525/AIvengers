import { Check } from "lucide-react";
import {
  mockAnswer,
  mockConversation,
  mockModel,
} from "@/lib/workspace/mock";

export function StatusBar() {
  return (
    <footer
      aria-label="ワークスペースの状態"
      className="flex h-[30px] shrink-0 items-center gap-3 overflow-hidden border-t border-line bg-surface px-4 text-[10px] text-muted"
    >
      <span className="inline-flex items-center gap-1 text-teal">
        <Check size={11} aria-hidden="true" />
        {mockConversation.savedLabel}
      </span>
      <span className="hidden items-center gap-1 md:inline-flex">
        <span
          className="size-1.5 rounded-full bg-teal"
          aria-hidden="true"
        />
        セッション {mockConversation.id}
      </span>
      <span className="ml-auto hidden items-center gap-3 font-mono text-[9px] lg:flex">
        <span>
          in {mockAnswer.usage.promptTokens} / out{" "}
          {mockAnswer.usage.completionTokens} tokens
        </span>
        <span>{(mockAnswer.usage.latencyMs / 1000).toFixed(1)}s</span>
        <span>${mockAnswer.usage.costUsd.toFixed(4)}</span>
      </span>
      <span
        className="ml-auto shrink-0 rounded-chip border border-line px-1.5 text-ink-2 lg:ml-0"
        lang="en"
      >
        {mockModel}
      </span>
    </footer>
  );
}
