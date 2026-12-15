import 'server-only';
import { chatCompletion } from '@/lib/ai/deepseek';
import { query } from '@/lib/db';
import type { WorkspaceChatMessage } from './chat-types';
import type {
  DevelopmentTheme,
  DevelopmentThemeExpert,
} from './theme-types';

const THEME_KEYS: readonly DevelopmentThemeExpert[] = [
  'pm',
  'se',
  'uiux',
  'db',
  'qa',
];

type ThemeRow = {
  expert_key: string;
  theme: string;
  source_conversation_id: string | null;
  updated_at: Date | string;
};

function toTheme(row: ThemeRow): DevelopmentTheme {
  return {
    expertKey: row.expert_key as DevelopmentThemeExpert,
    theme: row.theme,
    sourceConversationId: row.source_conversation_id,
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : new Date(row.updated_at).toISOString(),
  };
}

export async function listDevelopmentThemes(
  projectId: string,
): Promise<DevelopmentTheme[]> {
  const result = await query<ThemeRow>(
    `SELECT expert_key, theme, source_conversation_id, updated_at
       FROM ws_development_themes
      WHERE project_id = $1`,
    [projectId],
  );
  return result.rows.map(toTheme);
}

export async function saveDevelopmentThemes(
  projectId: string,
  themes: Partial<Record<DevelopmentThemeExpert, string>>,
  sourceConversationId: string,
): Promise<void> {
  for (const expertKey of THEME_KEYS) {
    const theme = themes[expertKey]?.trim();
    if (!theme) continue;
    await query(
      `INSERT INTO ws_development_themes
         (project_id, expert_key, theme, source_conversation_id, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (project_id, expert_key)
       DO UPDATE SET theme = EXCLUDED.theme,
                     source_conversation_id = EXCLUDED.source_conversation_id,
                     updated_at = now()`,
      [projectId, expertKey, theme, sourceConversationId],
    );
  }
}

function excerpt(messages: WorkspaceChatMessage[]): string {
  return messages
    .filter((message) => message.role === 'user' || message.content.trim())
    .slice(-8)
    .map((message) => {
      const speaker =
        message.role === 'user'
          ? 'ユーザー'
          : message.expertId
            ? `${message.expertId} AI`
            : 'AI';
      return `【${speaker}】\n${message.content.trim().slice(0, 1800)}`;
    })
    .join('\n\n');
}

export async function generateDevelopmentThemes(
  projectName: string,
  messages: WorkspaceChatMessage[],
): Promise<Partial<Record<DevelopmentThemeExpert, string>>> {
  const result = await chatCompletion(
    [
      {
        role: 'system',
        content:
          'あなたはプロジェクトマネージャーです。5体チームの会話をもとに、次に各専門AIが担当する開発テーマを1文ずつ決めてください。専門用語を避け、中学生にも伝わるやさしい日本語で、何を作るか・どう進めるかが具体的に分かるようにしてください。各テーマは80文字以内。必ず次のJSONだけを出力し、説明文やコードフェンスは付けないでください。\n{"pm":"...","se":"...","uiux":"...","db":"...","qa":"..."}',
      },
      {
        role: 'user',
        content: `プロジェクト名: ${projectName}\n\nこれまでの5体チームの会話:\n${excerpt(messages)}`,
      },
    ],
    {
      temperature: 0.2,
      thinking: false,
      maxTokens: 1200,
    },
  );

  const text = result.text.trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('開発テーマの JSON を取得できませんでした');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('開発テーマの JSON を解析できませんでした');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('開発テーマの形式が正しくありません');
  }

  const themes: Partial<Record<DevelopmentThemeExpert, string>> = {};
  for (const key of THEME_KEYS) {
    const value = (parsed as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim()) {
      themes[key] = value.trim().slice(0, 160);
    }
  }
  if (Object.keys(themes).length !== THEME_KEYS.length) {
    throw new Error('5 体分の開発テーマが揃いませんでした');
  }
  return themes;
}
