import { connection } from 'next/server';
import { ResearchDashboard } from '@/components/workspace/ResearchDashboard';
import { SkipLink } from '@/components/workspace/SkipLink';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { isResearchAuthorized } from '@/lib/workspace/research-auth';
import { getResearchData } from '@/lib/workspace/research-repository';

export const metadata = {
  title: '研究ダッシュボード | AIvengers',
};

function PasscodeGate({ invalid }: { invalid: boolean }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#research-main" />
      <WorkspacePageHeader
        current="research"
        title="研究ダッシュボード"
        description="実験者専用の集計画面です"
      />
      <main id="research-main" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 py-10">
        <form
          method="get"
          action="/research"
          className="w-full max-w-sm rounded-lg border border-line bg-surface p-5"
        >
          <h2 className="text-base font-semibold">パスコード</h2>
          <p className="mt-2 text-xs leading-5 text-muted">
            研究ダッシュボードは実験者専用です。環境変数 RESEARCH_PASSCODE の値を入力してください。
          </p>
          <label htmlFor="research-passcode" className="mt-4 block text-sm font-semibold">
            パスコード
          </label>
          <input
            id="research-passcode"
            name="passcode"
            type="password"
            autoComplete="current-password"
            className="mt-2 w-full rounded border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue"
          />
          {invalid && (
            <p role="alert" className="mt-2 text-xs text-rose">
              パスコードが正しくありません。
            </p>
          )}
          <button
            type="submit"
            className="mt-4 w-full rounded bg-ink px-4 py-2 text-sm font-semibold text-surface"
          >
            開く
          </button>
        </form>
      </main>
    </div>
  );
}

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ passcode?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const required = process.env.RESEARCH_PASSCODE?.trim();
  if (required && !isResearchAuthorized(params.passcode ?? null)) {
    return <PasscodeGate invalid={Boolean(params.passcode)} />;
  }
  const data = await getResearchData();
  return (
    <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#research-main" />
      <WorkspacePageHeader
        current="research"
        title="研究ダッシュボード"
        description="被験者実験の進行・集計・ルーブリック・CSV"
      />
      <main id="research-main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
        <ResearchDashboard data={data} passcode={params.passcode ?? ''} />
      </main>
    </div>
  );
}
