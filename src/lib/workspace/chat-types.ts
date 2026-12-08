export type WorkspaceConversation = {
  id: string;
  projectId: string;
  title: string;
  condition: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceMessageRole = 'user' | 'assistant' | 'system';
export type WorkspaceChatRole = 'user' | 'assistant';

export type WorkspaceMessage = {
  id: string;
  conversationId: string;
  role: WorkspaceMessageRole;
  expertId: string | null;
  content: string;
  reasoning: string | null;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number | null;
  createdAt: string;
};

export type WorkspaceChatMessage = WorkspaceMessage & {
  role: WorkspaceChatRole;
};

export type ChatUsage = {
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
};
