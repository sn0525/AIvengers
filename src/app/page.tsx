import { connection } from 'next/server';
import Link from 'next/link';
import { ArrowRight, LayoutGrid, Plus, Settings } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import {
  getWorkspaceContext,
  listWorkspaceProjects,
} from '@/lib/workspace/repository';

const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tokyo',
});

type ProjectCard = {
  id: string;
  name: string;
  description: string;
  activeStep: string;
  progress: number;
  doneSteps: number;
  totalSteps: number;
  documentCount: number;
  updatedAt: string;
};

function formatDate(value: string): string {
  return DATE_FORMATTER.format(new Date(value));
}

export default async function ProjectsPage() {
  await connection();
  const projects = await listWorkspaceProjects();
  const cards: ProjectCard[] = [];

  for (const project of projects) {
    const context = await getWorkspaceContext(project.id);
    const steps = context?.steps ?? [];
    const doneSteps = steps.filter((step) => step.status === 'done').length;
    const activeStep =
      steps.find((step) => step.status === 'active')?.name ?? '未設定';
    cards.push({
      id: project.id,
      name: project.name,
      description: project.description || 'プロジェクトの説明はまだありません。',
      activeStep,
      progress:
        steps.length > 0 ? Math.round((doneSteps / steps.length) * 100) : 0,
      doneSteps,
      totalSteps: steps.length,
      documentCount: context?.documents.length ?? 0,
      updatedAt: project.updatedAt,
    });
  }

  cards.sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );

  return (
    <AppShell
      projects={projects}
      title="プロジェクト一覧"
      subtitle="所属プロジェクト"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-muted">
              MY PROJECTS
            </p>
            <h1 className="mt-1 text-[26px] font-bold tracking-tight text-ink">
              マイ・プロジェクト
            </h1>
            <p className="mt-1 text-[11px] text-muted">
              AI 共同開発チームとのプロジェクト一覧です。
            </p>
          </div>
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-1.5 rounded-button bg-blue px-3 py-2 text-[10px] font-medium text-surface hover:bg-blue-ink"
          >
            <Plus size={13} aria-hidden="true" />
            新規プロジェクト作成
          </Link>
        </div>

        {cards.length === 0 ? (
          <section className="mt-7 rounded-card border border-dashed border-line-2 bg-surface px-6 py-14 text-center">
            <LayoutGrid size={26} className="mx-auto text-faint" aria-hidden="true" />
            <p className="mt-3 text-[13px] font-semibold text-ink-2">
              プロジェクトがありません
            </p>
            <p className="mt-1 text-[10px] text-muted">
              DB のシードを実行するか、次の Phase でプロジェクトを作成してください。
            </p>
          </section>
        ) : (
          <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => (
              <article
                key={card.id}
                className="group relative rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-blue/50"
              >
                <Link
                  href={`/projects/${encodeURIComponent(card.id)}?expert=team&mode=free&ref=none`}
                  aria-label={`${card.name} の開発室に入る`}
                  className="absolute inset-0 z-0 rounded-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                />
                <div className="pointer-events-none relative z-10 flex h-full flex-col">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full bg-blue-soft text-[10px] font-bold text-blue-ink">
                    PM
                  </span>
                  <span className="text-[9px] font-medium text-ink-2">
                    PM AI 主導
                  </span>
                  <span className="ml-auto rounded-chip bg-blue-soft px-2 py-0.5 text-[8px] font-medium text-blue-ink">
                    現在工程: {card.activeStep}
                  </span>
                </div>

                <h2 className="mt-4 text-[16px] font-bold leading-[1.5] text-ink">
                  {card.name}
                </h2>
                <p className="mt-1.5 line-clamp-3 text-[11px] leading-[1.8] text-muted">
                  {card.description}
                </p>

                <div className="mt-auto pt-5">
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="font-medium text-ink-2">開発進捗</span>
                    <span className="font-mono font-semibold text-teal">
                      {card.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-teal transition-[width]"
                      style={{ width: `${Math.max(card.progress, 2)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[8.5px] text-muted">
                    工程 {card.doneSteps}/{card.totalSteps} 完了 ・ 資料{' '}
                    {card.documentCount} 件
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-[8.5px] text-muted">
                      最終更新 {formatDate(card.updatedAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/projects/${encodeURIComponent(card.id)}/settings`}
                        aria-label={`${card.name} の設定`}
                        className="pointer-events-auto relative z-20 inline-flex size-6 items-center justify-center rounded-button border border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink-2"
                      >
                        <Settings size={11} aria-hidden="true" />
                      </Link>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-ink">
                        開発室に入る
                        <ArrowRight size={11} aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
