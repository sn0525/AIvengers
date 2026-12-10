export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="flex h-dvh min-h-0 flex-col overflow-hidden bg-paper text-ink"
    >
      <span className="sr-only">読み込み中</span>
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:px-5">
        <div className="size-8 shrink-0 animate-pulse rounded-button bg-surface-2" />
        <div className="h-3 w-24 animate-pulse rounded-chip bg-surface-2" />
        <div className="ml-auto flex items-center gap-2">
          <div className="h-6 w-16 animate-pulse rounded-chip bg-surface-2" />
          <div className="size-8 animate-pulse rounded-full bg-surface-2" />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[272px] shrink-0 flex-col gap-4 overflow-hidden border-r border-line bg-rail p-4 lg:flex">
          <div className="h-32 animate-pulse rounded-card border border-line bg-surface" />
          <div className="space-y-2">
            <div className="h-2.5 w-16 animate-pulse rounded-chip bg-line" />
            <div className="h-8 animate-pulse rounded-button bg-surface" />
            <div className="h-8 animate-pulse rounded-button bg-surface" />
            <div className="h-8 animate-pulse rounded-button bg-surface" />
          </div>
          <div className="space-y-2">
            <div className="h-2.5 w-20 animate-pulse rounded-chip bg-line" />
            <div className="h-10 animate-pulse rounded-panel bg-surface" />
            <div className="h-10 animate-pulse rounded-panel bg-surface" />
          </div>
        </div>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-paper">
          <div className="shrink-0 border-b border-line bg-surface px-6 py-4">
            <div className="h-4 w-40 animate-pulse rounded-chip bg-surface-2" />
            <div className="mt-2 h-3 w-64 max-w-full animate-pulse rounded-chip bg-surface-2" />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden px-6 py-6">
            <div className="mx-auto w-full max-w-[900px] space-y-4">
              <div className="ml-auto h-16 w-3/4 animate-pulse rounded-card border border-line-2 bg-surface-2" />
              <div className="h-56 animate-pulse rounded-card border border-line bg-surface" />
              <div className="h-24 animate-pulse rounded-panel border border-line bg-surface-2" />
            </div>
          </div>
        </main>

        <div className="hidden w-[356px] shrink-0 flex-col gap-3 overflow-hidden border-l border-line bg-surface p-4 xl:flex">
          <div className="h-8 w-40 animate-pulse rounded-button bg-surface-2" />
          <div className="h-28 animate-pulse rounded-panel border border-line bg-surface-2" />
          <div className="h-28 animate-pulse rounded-panel border border-line bg-surface-2" />
          <div className="h-20 animate-pulse rounded-panel border border-line bg-surface-2" />
        </div>
      </div>

      <div className="flex h-[30px] shrink-0 items-center border-t border-line bg-surface px-4">
        <div className="h-2.5 w-32 animate-pulse rounded-chip bg-surface-2" />
      </div>
    </div>
  );
}
