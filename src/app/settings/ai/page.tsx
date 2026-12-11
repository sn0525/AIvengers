import { connection } from 'next/server';
import { headers } from 'next/headers';
import { AppShell } from '@/components/app/AppShell';
import { AiSettingsForm } from '@/components/app/AiSettingsForm';
import { listWorkspaceProjects } from '@/lib/workspace/repository';
import { isLocalRequestHeaders } from '@/lib/security/local-request';

export default async function AiSettingsPage() {
  await connection();
  const requestHeaders = await headers();
  const local = isLocalRequestHeaders(requestHeaders);
  const projects = await listWorkspaceProjects();

  if (!local) {
    return (
      <AppShell projects={projects} title="AI 接続設定">
        <div className="mx-auto max-w-xl px-5 py-10 sm:px-8">
          <div className="rounded-card border border-line bg-surface p-6 shadow-card">
            <h1 className="text-[18px] font-bold text-ink">ローカル限定の設定です</h1>
            <p className="mt-2 text-[11px] leading-[1.8] text-muted">
              AI 接続設定は、サーバーを起動した PC の `http://localhost:3000/settings/ai`
              からのみ変更できます。
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell projects={projects} title="AI 接続設定" subtitle="DeepSeek API キー">
      <AiSettingsForm />
    </AppShell>
  );
}
