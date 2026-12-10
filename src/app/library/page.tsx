import { connection } from 'next/server';
import { LibraryWorkspace } from '@/components/workspace/LibraryWorkspace';
import { SkipLink } from '@/components/workspace/SkipLink';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { getWorkspaceContext } from '@/lib/workspace/repository';

export const metadata = {
  title: '資料ライブラリ | AIvengers',
};

export default async function LibraryPage() {
  await connection();
  const context = await getWorkspaceContext();
  return (
    <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
      <SkipLink href="#library-main" />
      <WorkspacePageHeader
        current="library"
        title="資料ライブラリ"
        description="RAG の対象になる資料を取り込み・管理します"
      />
      <main id="library-main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
        <LibraryWorkspace initialDocuments={context?.documents ?? []} />
      </main>
    </div>
  );
}
