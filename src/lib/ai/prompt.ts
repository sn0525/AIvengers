import type { ChatMessage } from './types';

export type PromptSpecialist = {
  name: string;
  roleDescription?: string | null;
  personality?: string | null;
  systemPrompt?: string | null;
};

export type PromptPhase = {
  name: string;
  status: string;
};

export type PromptContext = {
  kind: string;
  content: string;
};

export type PromptArtifact = {
  title: string;
  kind: string;
};

export type PromptHistory = {
  role: 'user' | 'assistant';
  content: string;
  specialistName?: string | null;
};

export type PromptInput = {
  specialist: PromptSpecialist;
  projectName: string;
  currentPhaseName: string | null;
  phases: PromptPhase[];
  context: PromptContext[];
  artifacts: PromptArtifact[];
  history: PromptHistory[];
  userContent: string;
};

const KIND_LABEL: Record<string, string> = {
  decision: '決定事項',
  constraint: '制約',
  summary: 'これまでの要約',
};

const STATUS_LABEL: Record<string, string> = {
  not_started: '未着手',
  in_progress: '進行中',
  done: '完了',
  skipped: 'スキップ',
};

export function buildSystemPrompt(input: PromptInput): string {
  const parts: string[] = [];

  parts.push(
    `あなたはAivengersの「${input.specialist.name}」です。学習者と一緒にシステム開発を進めます。`,
  );
  if (input.specialist.roleDescription) {
    parts.push(`【役割】${input.specialist.roleDescription}`);
  }
  if (input.specialist.personality) {
    parts.push(`【話し方・性格】${input.specialist.personality}`);
  }
  if (input.specialist.systemPrompt) {
    parts.push(input.specialist.systemPrompt);
  }

  parts.push(`【プロジェクト】${input.projectName}`);
  if (input.currentPhaseName) {
    parts.push(`【現在の工程】${input.currentPhaseName}`);
  }
  if (input.phases.length > 0) {
    const phaseText = input.phases
      .slice(0, 10)
      .map((p) => `${p.name}（${STATUS_LABEL[p.status] ?? p.status}）`)
      .join(' → ');
    parts.push(`【工程の流れ】${phaseText}`);
  }

  const context = input.context.slice(0, 20);
  if (context.length > 0) {
    parts.push(
      '【共有情報】\n' +
        context
          .map((c) => `- ${KIND_LABEL[c.kind] ?? c.kind}：${c.content}`)
          .join('\n'),
    );
  }

  const artifacts = input.artifacts.slice(0, 10);
  if (artifacts.length > 0) {
    parts.push(
      `【保存済みの成果物】${artifacts
        .map((a) => `${a.title}（${a.kind}）`)
        .join('、')}`,
    );
  }

  parts.push(
    [
      '【回答方針】',
      '- 日本語で、学習者にわかりやすく答える。',
      '- 専門用語は短く補足する。',
      '- 必要に応じて「なぜこの作業が必要か」を1〜2文で添える。',
      '- 実装を急ぐ前に、設計が済んでいるか確認する。',
      '- 不明な点は推測で埋めず、確認質問をする。',
    ].join('\n'),
  );

  return parts.join('\n\n');
}

export function buildChatMessages(input: PromptInput): ChatMessage[] {
  const messages: ChatMessage[] = [
    { role: 'system', content: buildSystemPrompt(input) },
  ];

  for (const item of input.history.slice(-20)) {
    if (item.role === 'assistant' && item.specialistName) {
      messages.push({
        role: 'assistant',
        content: `【${item.specialistName}】${item.content}`,
      });
    } else {
      messages.push({ role: item.role, content: item.content });
    }
  }

  messages.push({ role: 'user', content: input.userContent });
  return messages;
}
