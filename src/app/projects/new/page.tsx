import { connection } from 'next/server';
import { AppShell } from '@/components/app/AppShell';
import { NewProjectForm } from '@/components/app/NewProjectForm';
import { listWorkspaceProjects } from '@/lib/workspace/repository';

export default async function NewProjectPage() {
  await connection();
  const projects = await listWorkspaceProjects();
  return (
    <AppShell projects={projects} title="新規プロジェクト" subtitle="プロジェクト作成">
      <NewProjectForm />
    </AppShell>
  );
}
