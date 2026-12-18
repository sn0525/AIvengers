import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/app/AppShell';
import { ProjectFilesWorkspace } from '@/components/workspace/ProjectFilesWorkspace';
import { getWorkspaceContext, listWorkspaceProjects } from '@/lib/workspace/repository';
import {
  getProjectFilePermission,
  listProjectFiles,
} from '@/lib/workspace/project-files-repository';

export default async function ProjectFilesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const [projects, context] = await Promise.all([
    listWorkspaceProjects(),
    getWorkspaceContext(id),
  ]);
  if (!context) notFound();

  const [files, alwaysAllow] = await Promise.all([
    listProjectFiles(context.project.id),
    getProjectFilePermission(context.project.id),
  ]);

  return (
    <AppShell
      projects={projects}
      currentProjectId={context.project.id}
      title="AIファイル"
      subtitle={`${context.project.name} のファイル操作`}
    >
      <ProjectFilesWorkspace
        projectId={context.project.id}
        projectName={context.project.name}
        initialFiles={files}
        initialAlwaysAllow={alwaysAllow}
      />
    </AppShell>
  );
}
