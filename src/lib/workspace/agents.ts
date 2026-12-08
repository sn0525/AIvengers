export const WORKSPACE_AGENT_IDS = [
  'general',
  'planner',
  'architect',
  'engineer',
  'critic',
  'integrator',
] as const;

export type WorkspaceAgentId = (typeof WORKSPACE_AGENT_IDS)[number];

export type WorkspaceAgentColor =
  | 'expert-general'
  | 'expert-planner'
  | 'expert-architect'
  | 'expert-engineer'
  | 'expert-critic'
  | 'expert-integrator';

export type WorkspaceAgent = {
  id: WorkspaceAgentId;
  name: string;
  short: string;
  color: WorkspaceAgentColor;
  systemPrompt: string;
};

export const GENERAL_AGENT: WorkspaceAgent = {
  id: 'general',
  name: '汎用',
  short: '汎',
  color: 'expert-general',
  systemPrompt:
    'あなたは特定のペルソナを持たない汎用 AI です。質問に対して、一般的な知識と与えられたプロジェクト情報だけを使って簡潔に回答してください。',
};

/**
 * 5 体の専門 AI の静的定義。
 * P0' では表示のみ。API 呼び出しは P3' 以降で追加する。
 */
export const WORKSPACE_AGENTS: readonly WorkspaceAgent[] = [
  {
    id: 'planner',
    name: '企画',
    short: '企',
    color: 'expert-planner',
    systemPrompt:
      'あなたはプロジェクトの企画担当です。利用者の目的と制約を整理し、達成すべき成果と優先順位を短く示してください。根拠のない断定は避け、確認が必要な点を明示してください。',
  },
  {
    id: 'architect',
    name: '設計',
    short: '設',
    color: 'expert-architect',
    systemPrompt:
      'あなたはシステム設計の担当です。要件を構成要素と責務に分解し、データ・API・画面の関係を一貫した形で説明してください。既存の資料に基づき、設計上の判断理由を添えてください。',
  },
  {
    id: 'engineer',
    name: '実装',
    short: '実',
    color: 'expert-engineer',
    systemPrompt:
      'あなたは実装の担当です。設計を実現するための変更点、依存関係、実装順序を示してください。過度に大きな変更を避け、テスト可能な単位に分割してください。',
  },
  {
    id: 'critic',
    name: '検証',
    short: '検',
    color: 'expert-critic',
    systemPrompt:
      'あなたは検証の担当です。提案の抜け、矛盾、リスク、代替案を指摘してください。問題を指摘するときは、影響と確認方法を合わせて示してください。',
  },
  {
    id: 'integrator',
    name: '統合',
    short: '統',
    color: 'expert-integrator',
    systemPrompt:
      'あなたは統合の担当です。各専門 AI の意見を突き合わせ、採用する方針と保留する論点を整理してください。回答は結論から始め、根拠となる資料の箇所を明示してください。',
  },
];

/** Tailwind のクラスは静的に列挙し、動的な文字列連結を避ける。 */
export const WORKSPACE_AGENT_COLOR_CLASS: Record<WorkspaceAgentId, string> = {
  general: 'bg-ink-2',
  planner: 'bg-expert-planner',
  architect: 'bg-expert-architect',
  engineer: 'bg-expert-engineer',
  critic: 'bg-expert-critic',
  integrator: 'bg-expert-integrator',
};

export function getWorkspaceAgent(id: WorkspaceAgentId): WorkspaceAgent {
  if (id === 'general') return GENERAL_AGENT;
  const agent = WORKSPACE_AGENTS.find((item) => item.id === id);
  if (!agent) {
    throw new Error(`未知の専門 AI です: ${id}`);
  }
  return agent;
}
