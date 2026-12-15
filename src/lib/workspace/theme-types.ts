export type DevelopmentThemeExpert = 'pm' | 'se' | 'uiux' | 'db' | 'qa';

export type DevelopmentTheme = {
  expertKey: DevelopmentThemeExpert;
  theme: string;
  nextAction: string | null;
  decision: string | null;
  decisionOptions: string[];
  greeting: string | null;
  sourceConversationId: string | null;
  updatedAt: string;
};

export type GeneratedDevelopmentTheme = {
  theme: string;
  nextAction: string;
  decision: string;
  decisionOptions: string[];
  greeting: string;
};
