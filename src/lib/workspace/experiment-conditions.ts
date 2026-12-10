export type ExperimentCondition = 'A' | 'B' | 'C' | 'D';
export type ExperimentTaskNo = 1 | 2 | 3 | 4;

export type AssignedSession = {
  condition: ExperimentCondition;
  taskNo: ExperimentTaskNo;
  position: 1 | 2 | 3 | 4;
};

export const CONDITION_ROWS = [
  ['A', 'B', 'C', 'D'],
  ['B', 'A', 'D', 'C'],
  ['C', 'D', 'A', 'B'],
  ['D', 'C', 'B', 'A'],
] as const;

export const TASK_ROWS = [
  [1, 2, 3, 4],
  [3, 4, 1, 2],
  [4, 3, 2, 1],
  [2, 1, 4, 3],
] as const;

export const CONDITION_LABEL: Record<ExperimentCondition, string> = {
  A: '汎用 AI',
  B: '専門 AI',
  C: '専門 AI + 根拠',
  D: 'マルチエージェント + 根拠',
};

export const CONDITION_DESCRIPTION: Record<ExperimentCondition, string> = {
  A: 'ペルソナなしの単一 AI に質問します。',
  B: '専門 AI 1 体に質問します。',
  C: '専門 AI 1 体と RAG（引用）を使います。',
  D: '5 体の専門 AI と RAG を使います。',
};

export const TASK_TITLE: Record<ExperimentTaskNo, string> = {
  1: '実装前に決めるべき「抜け」を3つ以上挙げる',
  2: '在庫の引当タイミングを2案以上比較し、採用案を決める',
  3: '障害・セキュリティ・運用のリスクを3つ挙げ、対策を書く',
  4: '実装手順を5ステップで書き、各ステップの完了条件を付ける',
};

export const TASK_PROMPT: Record<ExperimentTaskNo, string> = {
  1: '仕様書を読み、実装前に決めるべき抜けを3つ以上挙げてください。判断理由も添えてください。',
  2: '在庫の引当タイミングについて2案以上を比較し、採用案と理由をまとめてください。',
  3: '障害・セキュリティ・運用のリスクを3つ以上挙げ、それぞれの対策を書いてください。',
  4: '実装手順を5ステップで書き、各ステップの完了条件を付けてください。',
};

export const QUESTION_HINTS: Record<ExperimentTaskNo, readonly string[]> = {
  1: [
    '実装前に決めるべき点は？',
    '注文確定の例外は？',
    '在庫・決済・通知の順序は？',
  ],
  2: [
    '引当タイミングの案を比較して',
    '決済失敗時に在庫はどうなる？',
    '整合性を保つ条件は？',
  ],
  3: [
    '障害・セキュリティ・運用のリスクは？',
    '対策と監視方法は？',
    '復旧手順は？',
  ],
  4: [
    '実装手順を5ステップで',
    '各ステップの完了条件は？',
    'テストで確認することは？',
  ],
};

export type ForcedConditionSettings = {
  mode: 'single' | 'expert' | 'rag' | 'multi';
  useRag: boolean;
  useMulti: boolean;
  expertId: string;
};

export function forcedSettings(
  condition: ExperimentCondition,
  expertId: string,
): ForcedConditionSettings {
  switch (condition) {
    case 'A':
      return {
        mode: 'single',
        useRag: false,
        useMulti: false,
        expertId: 'general',
      };
    case 'B':
      return {
        mode: 'expert',
        useRag: false,
        useMulti: false,
        expertId,
      };
    case 'C':
      return {
        mode: 'rag',
        useRag: true,
        useMulti: false,
        expertId,
      };
    case 'D':
      return {
        mode: 'multi',
        useRag: true,
        useMulti: true,
        expertId,
      };
  }
}

export function assignSessions(orderIndex: number): AssignedSession[] {
  if (!Number.isInteger(orderIndex) || orderIndex < 0 || orderIndex > 3) {
    throw new Error('orderIndex は 0〜3 で指定してください');
  }
  const conditions = CONDITION_ROWS[orderIndex];
  const tasks = TASK_ROWS[orderIndex];
  return conditions.map((condition, index) => ({
    condition,
    taskNo: tasks[index] as ExperimentTaskNo,
    position: (index + 1) as 1 | 2 | 3 | 4,
  }));
}
