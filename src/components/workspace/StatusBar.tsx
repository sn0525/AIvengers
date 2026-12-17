import { Check } from "lucide-react";
import { getAiKeyStatus } from "@/lib/ai/api-key-store";

export async function StatusBar({
  conversationId,
}: {
  conversationId?: string | null;
}) {
  const aiStatus = await getAiKeyStatus();
  const model = aiStatus.model;
  const sessionLabel = conversationId ? conversationId.slice(0, 8) : "—";

  return (
    <footer
      aria-label="ワークスペースの状態"
      className="flex h-[30px] shrink-0 items-center gap-3 overflow-hidden border-t border-line bg-surface px-4 text-[10px] text-muted"
    >
      <span className="inline-flex items-center gap-1 text-teal">
        <Check size={11} aria-hidden="true" />
        自動保存済み
      </span>
      <span className="hidden items-center gap-1 md:inline-flex">
        <span
          className="size-1.5 rounded-full bg-teal"
          aria-hidden="true"
        />
        セッション {sessionLabel}
      </span>
      <span
        className="ml-auto shrink-0 rounded-chip border border-line px-1.5 text-ink-2"
        lang="en"
      >
        {model}
      </span>
    </footer>
  );
}
