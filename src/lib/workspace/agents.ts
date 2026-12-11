export const WORKSPACE_AGENT_IDS = [
  'general',
  'pm',
  'se',
  'uiux',
  'db',
  'qa',
  'pm_final',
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

export const PM_AGENT: WorkspaceAgent = {
  id: 'pm',
  name: 'PM',
  short: 'PM',
  color: 'expert-planner',
  systemPrompt:
    'あなたはプロジェクトマネージャーです。目的・利用者・スコープ・優先順位・タスク・リスクを整理し、プロジェクト全体の進行と意思決定を支援してください。未確定事項と次アクションを明確にしてください。',
};

export const SE_AGENT: WorkspaceAgent = {
  id: 'se',
  name: 'SE',
  short: 'SE',
  color: 'expert-architect',
  systemPrompt:
    'あなたはシステムエンジニアです。要件を整理し、システム構成・データ・API・画面の関係を一貫した形で設計してください。非機能要件と代替案、判断理由も示してください。',
};

export const UIUX_AGENT: WorkspaceAgent = {
  id: 'uiux',
  name: 'UI/UX',
  short: 'UX',
  color: 'expert-engineer',
  systemPrompt:
    'あなたは UI/UX デザイナーです。利用者の目的と文脈から、画面構成・導線・操作・フィードバック・アクセシビリティを検討してください。使いやすさの根拠と未確定の仮説を分けて示してください。',
};

export const DB_AGENT: WorkspaceAgent = {
  id: 'db',
  name: 'DB',
  short: 'DB',
  color: 'expert-critic',
  systemPrompt:
    'あなたはデータベース担当です。データ構造・テーブル・制約・整合性・トランザクション・マイグレーション・検索性能を設計してください。既存データとの互換性と移行手順も示してください。',
};

export const QA_AGENT: WorkspaceAgent = {
  id: 'qa',
  name: 'QA',
  short: 'QA',
  color: 'expert-integrator',
  systemPrompt:
    'あなたは品質保証担当です。テスト方針・受入条件・異常系・境界値・回帰・非機能の確認方法を設計してください。リスクの大きい箇所から優先順位を付けてください。',
};

export const PM_FINAL_AGENT: WorkspaceAgent = {
  id: 'pm_final',
  name: 'PM（統合）',
  short: 'PM',
  color: 'expert-planner',
  systemPrompt:
    'あなたはプロジェクトマネージャーとして、SE・UI/UX・DB・QA と PM の論点を統合します。結論・根拠・対立点・決定事項・次アクションを 1 つの実行可能な答えにまとめてください。',
};

/** 左タブに表示する 5 体。PM（統合）はチーム実行の最終段だけで使う。 */
export const WORKSPACE_EXPERTS: readonly WorkspaceAgent[] = [
  PM_AGENT,
  SE_AGENT,
  UIUX_AGENT,
  DB_AGENT,
  QA_AGENT,
];

/** マルチ実行の 6 段（PM の進行と統合を含む）。 */
export const WORKSPACE_AGENTS: readonly WorkspaceAgent[] = [
  PM_AGENT,
  SE_AGENT,
  UIUX_AGENT,
  DB_AGENT,
  QA_AGENT,
  PM_FINAL_AGENT,
];

/** Tailwind のクラスは静的に列挙し、動的な文字列連結を避ける。 */
export const WORKSPACE_AGENT_COLOR_CLASS: Record<WorkspaceAgentId, string> = {
  general: 'bg-ink-2',
  pm: 'bg-expert-planner',
  se: 'bg-expert-architect',
  uiux: 'bg-expert-engineer',
  db: 'bg-expert-critic',
  qa: 'bg-expert-integrator',
  pm_final: 'bg-expert-planner',
};

export function getWorkspaceAgent(id: WorkspaceAgentId): WorkspaceAgent {
  if (id === 'general') return GENERAL_AGENT;
  if (id === 'pm') return PM_AGENT;
  if (id === 'se') return SE_AGENT;
  if (id === 'uiux') return UIUX_AGENT;
  if (id === 'db') return DB_AGENT;
  if (id === 'qa') return QA_AGENT;
  if (id === 'pm_final') return PM_FINAL_AGENT;
  throw new Error(`未知の専門 AI です: ${id}`);
}
