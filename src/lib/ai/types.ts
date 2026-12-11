export type ChatRole = 'system' | 'user' | 'assistant';

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type AiUsage = {
  promptTokens: number;
  completionTokens: number;
  latencyMs?: number;
};

export type AiResult = {
  text: string;
  usage: AiUsage;
};
