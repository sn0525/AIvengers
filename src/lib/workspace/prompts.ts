import type { ChatMessage } from '@/lib/ai/types';
import type { WorkspaceAgent } from './agents';
import type { WorkspaceChatMessage } from './chat-types';
import type { WorkspaceContext } from './repository';

export function buildWorkspaceSystemPrompt(
  context: WorkspaceContext,
  agent: WorkspaceAgent,
): string {
  const activeStep = context.steps.find((step) => step.status === 'active');
  const decisions =
    context.decisions.length > 0
      ? context.decisions
          .map((decision) => `- ${decision.code}: ${decision.body}`)
          .join('\n')
      : '- なし';

  return [
    'あなたは「AIvengers」の専門AIです。卒業研究プロジェクトの開発支援を行います。',
    '',
    '# 基本ルール',
    '- 日本語で、Markdown を使って回答する。見出しは ### まで。',
    '- 結論を最初に書く。その後に根拠・詳細・リスクを続ける。',
    '- 今回は参照資料を渡していない。プロジェクト固有の事実として扱える資料はない。',
    '- 一般知識を使う場合は「一般知識」と明記する。',
    '- 不明な点は「未確定」と書く。推測で埋めない。',
    '- 同じ内容を繰り返さない。箇条書きを優先する。',
    '- 回答は 600〜1,200 字を目安にする。',
    '',
    '# プロジェクト',
    `- 名前: ${context.project.name}`,
    `- 現在の工程: ${activeStep?.name ?? '未設定'}`,
    '- 確定済みの決定事項:',
    decisions,
    '',
    '# 今回の担当',
    agent.systemPrompt,
    '',
    '# 出力',
    '結論、根拠、リスク、次アクションの順で整理してください。',
  ].join('\n');
}

export function toChatMessages(
  history: WorkspaceChatMessage[],
): ChatMessage[] {
  return history.slice(-20).map((message) => ({
    role: message.role,
    content: message.content,
  }));
}
