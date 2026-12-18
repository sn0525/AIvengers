export type DevelopmentThemeExpert = 'pm' | 'se' | 'uiux' | 'db' | 'qa';

export type DevelopmentTheme = {
  expertKey: DevelopmentThemeExpert;
  theme: string;
  decision: string | null;
  nextDecision: string | null;
  readyForNext: boolean;
  decisionAnswer: string | null;
  recommendedOption: string | null;
  decisionOptions: string[];
  greeting: string | null;
  stepName: string | null;
  sourceConversationId: string | null;
  updatedAt: string;
};

export type GeneratedDevelopmentTheme = {
  theme: string;
  decision: string;
  nextDecision: string;
  readyForNext: boolean;
  recommendedOption: string | null;
  decisionOptions: string[];
  greeting: string;
};
