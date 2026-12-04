import type { WorkspaceAgentId } from './agents';

export type WorkspaceProject = {
  id: string;
  name: string;
  description: string;
  period: string;
  progress: number;
};

export type WorkspaceStepStatus = 'done' | 'active' | 'todo';

export type WorkspaceStep = {
  id: string;
  code: string;
  name: string;
  status: WorkspaceStepStatus;
};

export type WorkspaceConversation = {
  id: string;
  projectId: string;
  title: string;
  condition: string;
  startedAt: string;
  referenceCount: number;
  savedLabel: string;
};

export type WorkspaceDocument = {
  id: string;
  title: string;
  kind: string;
  updatedAt: string;
};

export type WorkspaceCitation = {
  id: string;
  marker: number;
  documentTitle: string;
  heading: string;
  excerpt: string;
  highlight: string;
  score: number;
};

export type WorkspaceAgentRunStatus = 'done' | 'running' | 'failed' | 'waiting';

export type WorkspaceAgentRun = {
  agentId: WorkspaceAgentId;
  status: WorkspaceAgentRunStatus;
  durationMs: number;
};

export type WorkspaceAnswer = {
  id: string;
  conversationId: string;
  content: string;
  createdAt: string;
  runs: readonly WorkspaceAgentRun[];
  citations: readonly WorkspaceCitation[];
  coverage: {
    ratio: number;
    citedClaims: number;
    uncitedClaims: number;
  };
  usage: {
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    costUsd: number;
  };
};

export type WorkspaceDecision = {
  id: string;
  code: string;
  body: string;
  status: '提案' | '合意' | '却下';
  decidedAt: string;
};

/** P0' の静的表示用。API・DB はまだ参照しない。 */
export const mockProject: WorkspaceProject = {
  id: 'project-001',
  name: 'AIvengers',
  description: '複数の専門 AI と要件を検討する卒業研究プロジェクト',
  period: '2026-10-06 — 2027-01-23',
  progress: 38,
};

export const mockSteps: readonly WorkspaceStep[] = [
  { id: 'step-1', code: '01', name: '背景整理', status: 'done' },
  { id: 'step-2', code: '02', name: '要件定義', status: 'active' },
  { id: 'step-3', code: '03', name: '設計レビュー', status: 'todo' },
  { id: 'step-4', code: '04', name: '実装・検証', status: 'todo' },
  { id: 'step-5', code: '05', name: '評価', status: 'todo' },
];

export const mockConversation: WorkspaceConversation = {
  id: 'conv-001',
  projectId: mockProject.id,
  title: '要件定義レビュー',
  condition: '条件 C',
  startedAt: '13:42',
  referenceCount: 2,
  savedLabel: '自動保存済み',
};

export const mockDocuments: readonly WorkspaceDocument[] = [
  {
    id: 'doc-001',
    title: '受発注システム 要件定義書',
    kind: '仕様書',
    updatedAt: '12/02',
  },
  {
    id: 'doc-002',
    title: '非機能要件メモ',
    kind: '仕様書',
    updatedAt: '11/30',
  },
  {
    id: 'doc-003',
    title: '定例議事録 2026-11-28',
    kind: '議事録',
    updatedAt: '11/28',
  },
];

export const mockQuestion = {
  id: 'message-001',
  content:
    '注文確定の処理順序と、可用性の目標値を要件にどう落とすべきか整理してください。',
  createdAt: '13:42',
} as const;

export const mockAnswer: WorkspaceAnswer = {
  id: 'message-002',
  conversationId: mockConversation.id,
  createdAt: '13:42',
  content:
    '受発注システムの要件では、注文確定の処理順序を先に固定すると、後続の設計がぶれません。在庫引当が成功した場合だけ注文を確定し、失敗したときは与信確認へ戻す流れが妥当です[1]。\n\n非機能面では、業務時間中の可用性 99.9% を前提に、計画停止の窓を業務時間外に限定する必要があります[2]。可用性の目標値を下げる場合は、復旧目標時間との整合を要件定義で確認してください。\n\n次に決めるべきことは、外部決済のタイムアウト時の再試行方針と、引当失敗が続いた場合のエスカレーション経路です。',
  runs: [
    { agentId: 'planner', status: 'done', durationMs: 820 },
    { agentId: 'architect', status: 'done', durationMs: 640 },
    { agentId: 'engineer', status: 'done', durationMs: 910 },
    { agentId: 'critic', status: 'done', durationMs: 520 },
    { agentId: 'integrator', status: 'done', durationMs: 430 },
  ],
  citations: [
    {
      id: 'citation-001',
      marker: 1,
      documentTitle: '受発注システム 要件定義書',
      heading: '3.2 注文確定',
      excerpt:
        '注文確定は在庫引当の成功後にのみ行う。引当に失敗した場合は与信確認へ戻し、二重引当を防ぐ。',
      highlight: '在庫引当',
      score: 0.92,
    },
    {
      id: 'citation-002',
      marker: 2,
      documentTitle: '非機能要件メモ',
      heading: '2.1 可用性',
      excerpt:
        '業務時間中の目標可用性は 99.9% とし、計画停止は業務時間外に限定する。復旧目標時間は 30 分以内とする。',
      highlight: '99.9%',
      score: 0.87,
    },
  ],
  coverage: {
    ratio: 86,
    citedClaims: 2,
    uncitedClaims: 0,
  },
  usage: {
    promptTokens: 1024,
    completionTokens: 486,
    latencyMs: 3820,
    costUsd: 0.0021,
  },
};

export const mockDecisions: readonly WorkspaceDecision[] = [
  {
    id: 'decision-001',
    code: 'D-004',
    body: '在庫引当の成功を注文確定の前提とする',
    status: '合意',
    decidedAt: '12/02',
  },
  {
    id: 'decision-002',
    code: 'D-005',
    body: '外部決済は Webhook で非同期に受け取る',
    status: '提案',
    decidedAt: '12/03',
  },
];

export const mockSelectedAgentId: WorkspaceAgentId = 'architect';

export const mockModel = 'deepseek-flash';
