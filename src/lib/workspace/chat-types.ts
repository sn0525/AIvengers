import type {
  WorkspaceCitation,
  WorkspaceCoverage,
} from './rag-types';

export type WorkspaceConversationMode = 'project' | 'free';

export type WorkspaceConversationExpert =
  | 'team'
  | 'planner'
  | 'architect'
  | 'engineer'
  | 'critic'
  | 'integrator';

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

export type WorkspaceChatAgentStatus =
  | 'waiting'
  | 'running'
  | 'done'
  | 'failed'
  | 'skipped';

export type WorkspaceChatAgent = {
  expertId: string;
  ordinal: number;
  status: WorkspaceChatAgentStatus;
  content: string;
  reasoning: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number | null;
};

export type WorkspaceChatMessage = WorkspaceMessage & {
  role: WorkspaceChatRole;
  /** 実行モード。過去のメッセージには無い場合がある。 */
  mode?: 'single' | 'multi';
  /** マルチエージェントの実行履歴。単一モードでは空。 */
  agents?: WorkspaceChatAgent[];
  /** 回答に付与された引用。 */
  citations?: WorkspaceCitation[];
  /** 引用カバレッジ。RAG なしの場合は null。 */
  coverage?: WorkspaceCoverage | null;
};

export type ChatUsage = {
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
};
