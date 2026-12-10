import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/app/AppShell';
import { ProjectSettingsForm } from '@/components/app/ProjectSettingsForm';
import {
  getWorkspaceContext,
  listWorkspaceProjects,
} from '@/lib/workspace/repository';

export default async function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const context = await getWorkspaceContext(id);
  if (!context) notFound();
  const projects = await listWorkspaceProjects();

  return (
    <AppShell
      projects={projects}
      currentProjectId={context.project.id}
      title="プロジェクト設定"
      subtitle={context.project.name}
    >
      <ProjectSettingsForm project={context.project} />
    </AppShell>
  );
}
