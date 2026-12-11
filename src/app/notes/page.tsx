import { connection } from 'next/server';
import Link from 'next/link';
import { ArrowLeft, Bookmark } from 'lucide-react';
import { SkipLink } from '@/components/workspace/SkipLink';
import { listArtifacts } from '@/lib/workspace/artifacts-repository';
import { getWorkspaceContext } from '@/lib/workspace/repository';

export const metadata = {
  title: '設計メモ | AIvengers',
};

const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function formatDate(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const context = await getWorkspaceContext(params.project);
  const notes = context
    ? (await listArtifacts(context.project.id)).filter(
        (artifact) => artifact.kind === 'note',
      )
    : [];

  return (
    <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#notes-main" />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink-2"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            ワークスペース
          </Link>
          <span className="text-faint">/</span>
          <div className="flex items-center gap-2">
            <Bookmark size={14} className="text-blue" aria-hidden="true" />
            <h1 className="text-[14px] font-bold">
            設計メモ
            {context ? (
              <span className="ml-2 text-[10px] font-normal text-muted">
                {context.project.name}
              </span>
            ) : null}
          </h1>
          </div>
          <span className="ml-auto text-[10px] text-muted">{notes.length} 件</span>
        </div>
      </header>

      <main
        id="notes-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6"
      >
        {notes.length === 0 ? (
          <section className="rounded-card border border-dashed border-line-2 bg-surface px-5 py-12 text-center">
            <Bookmark size={24} className="mx-auto text-faint" aria-hidden="true" />
            <p className="mt-3 text-[12.5px] font-medium text-ink-2">
              設計メモはまだありません
            </p>
            <p className="mt-1 text-[10px] text-muted">
              5 体チームか専門 AI に相談し、回答を「設計メモに保存」してください。
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex rounded-button bg-blue px-3 py-1.5 text-[10px] font-medium text-surface hover:bg-blue-ink"
            >
              ワークスペースへ
            </Link>
          </section>
        ) : (
          <ul className="space-y-3">
            {notes.map((note) => (
              <li
                key={note.id}
                className="rounded-card border border-line bg-surface p-4 shadow-card"
              >
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[13px] font-bold text-ink">{note.title}</h2>
                    <p className="mt-0.5 text-[9px] text-muted">
                      保存 {formatDate(note.updatedAt)}
                    </p>
                  </div>
                  <span className="rounded-chip bg-blue-soft px-2 py-0.5 text-[9px] font-medium text-blue-ink">
                    設計メモ
                  </span>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-[10px] font-medium text-blue-ink">
                    本文を開く
                  </summary>
                  <pre className="mt-2 max-h-[480px] overflow-y-auto whitespace-pre-wrap border-t border-line pt-2 font-sans text-[11.5px] leading-[1.9] text-ink-2">
                    {note.content}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
