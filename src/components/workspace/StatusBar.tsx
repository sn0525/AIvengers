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
      className="flex h-[30px] shrink-0 items-center gap-3 border-t border-line bg-surface px-4 text-[10px] text-muted"
    >
      <span className="inline-flex items-center gap-1 text-teal">
        <Check size={11} aria-hidden="true" />
        {mockConversation.savedLabel}
      </span>
      <span className="hidden items-center gap-1 sm:inline-flex">
        <span
          className="size-1.5 rounded-full bg-teal"
          aria-hidden="true"
        />
        セッション {mockConversation.id}
      </span>
      <span className="ml-auto flex items-center gap-3 font-mono text-[9px]">
        <span>
          in {mockAnswer.usage.promptTokens} / out{" "}
          {mockAnswer.usage.completionTokens} tokens
        </span>
        <span>{(mockAnswer.usage.latencyMs / 1000).toFixed(1)}s</span>
        <span>${mockAnswer.usage.costUsd.toFixed(4)}</span>
        <span
          className="rounded-chip border border-line px-1.5 text-ink-2"
          lang="en"
        >
          {mockModel}
        </span>
      </span>
    </footer>
  );
}
