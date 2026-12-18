import { connection } from 'next/server';
import { AppShell } from '@/components/app/AppShell';
import { AiSettingsForm } from '@/components/app/AiSettingsForm';
import { listWorkspaceProjects } from '@/lib/workspace/repository';

export default async function AiSettingsPage() {
  await connection();
  const projects = await listWorkspaceProjects();

  return (
    <AppShell projects={projects} title="AI 接続設定" subtitle="使用するAIとAPIキー">
      <AiSettingsForm />
    </AppShell>
  );
}
