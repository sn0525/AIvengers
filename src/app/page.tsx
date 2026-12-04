import { connection } from "next/server";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { getWorkspaceContext } from "@/lib/workspace/repository";

export default async function Home() {
  await connection();
  const context = await getWorkspaceContext();
  return <WorkspaceShell context={context} />;
}
