import { connection } from "next/server";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import {
  getOrCreateConversation,
  listMessages,
} from "@/lib/workspace/chat-repository";
import { getWorkspaceContext } from "@/lib/workspace/repository";

export default async function Home() {
  await connection();
  const context = await getWorkspaceContext();
  const conversation = context
    ? await getOrCreateConversation(context.project.id)
    : null;
  const initialMessages = conversation
    ? await listMessages(conversation.id)
    : [];
  return (
    <WorkspaceShell
      context={context}
      conversation={conversation}
      initialMessages={initialMessages}
    />
  );
}
