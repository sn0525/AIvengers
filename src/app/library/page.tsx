import { connection } from 'next/server';
import { LibraryWorkspace } from '@/components/workspace/LibraryWorkspace';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { getWorkspaceContext } from '@/lib/workspace/repository';

export const metadata = {
  title: '資料ライブラリ | AIvengers',
};

export default async function LibraryPage() {
  await connection();
  const context = await getWorkspaceContext();
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <WorkspacePageHeader
        current="library"
        title="資料ライブラリ"
        description="RAG の対象になる資料を取り込み・管理します"
      />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <LibraryWorkspace initialDocuments={context?.documents ?? []} />
      </main>
    </div>
  );
}
