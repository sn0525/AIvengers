export type DevelopmentThemeExpert = 'pm' | 'se' | 'uiux' | 'db' | 'qa';

export type DevelopmentTheme = {
  expertKey: DevelopmentThemeExpert;
  theme: string;
  sourceConversationId: string | null;
  updatedAt: string;
};
