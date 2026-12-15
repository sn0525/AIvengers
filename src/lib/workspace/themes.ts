import 'server-only';
import { chatCompletion } from '@/lib/ai/deepseek';
import { query } from '@/lib/db';
import type { WorkspaceChatMessage } from './chat-types';
import type {
  DevelopmentTheme,
  DevelopmentThemeExpert,
  GeneratedDevelopmentTheme,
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
  next_action: string | null;
  decision: string | null;
  greeting: string | null;
  source_conversation_id: string | null;
  updated_at: Date | string;
};

function toTheme(row: ThemeRow): DevelopmentTheme {
  return {
    expertKey: row.expert_key as DevelopmentThemeExpert,
    theme: row.theme,
    nextAction: row.next_action,
    decision: row.decision,
    greeting: row.greeting,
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
    `SELECT expert_key, theme, next_action, decision, greeting,
            source_conversation_id, updated_at
       FROM ws_development_themes
      WHERE project_id = $1`,
    [projectId],
  );
  return result.rows.map(toTheme);
}

export async function saveDevelopmentThemes(
  projectId: string,
  themes: Partial<Record<DevelopmentThemeExpert, GeneratedDevelopmentTheme>>,
  sourceConversationId: string,
): Promise<void> {
  for (const expertKey of THEME_KEYS) {
    const theme = themes[expertKey];
    if (!theme?.theme.trim()) continue;
    await query(
      `INSERT INTO ws_development_themes
         (project_id, expert_key, theme, next_action, decision, greeting,
          source_conversation_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())
       ON CONFLICT (project_id, expert_key)
       DO UPDATE SET theme = EXCLUDED.theme,
                     next_action = EXCLUDED.next_action,
                     decision = EXCLUDED.decision,
                     greeting = EXCLUDED.greeting,
                     source_conversation_id = EXCLUDED.source_conversation_id,
                     updated_at = now()`,
      [
        projectId,
        expertKey,
        theme.theme.trim(),
        theme.nextAction.trim() || null,
        theme.decision.trim() || null,
        theme.greeting.trim() || null,
        sourceConversationId,
      ],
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

function textValue(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim()
    ? value.trim().slice(0, 200)
    : fallback;
}

export async function generateDevelopmentThemes(
  projectName: string,
  messages: WorkspaceChatMessage[],
): Promise<Partial<Record<DevelopmentThemeExpert, GeneratedDevelopmentTheme>>> {
  const result = await chatCompletion(
    [
      {
        role: 'system',
        content:
          'あなたはプロジェクトマネージャーです。5体チームの会話をもとに、次に各専門AIが担当する開発テーマを作ってください。専門用語を避け、中学生にも伝わるやさしい日本語にしてください。各AIについて次の4項目を、必ずJSONだけで出力してください。\n- theme: 開発テーマ（1文、80文字以内）\n- nextAction: 次にやること（話し言葉で1文、80文字以内。例:「まず、誰が使うかを決めよう」）\n- decision: 決めること（話し言葉で1文、80文字以内。例:「最初に作る機能を決めよう」）\n- greeting: 画面を開いたときにそのAIが話しかける第一声（話し言葉で2文以内、100文字以内。例:「PMだよ。まずはここから一緒に進めよう」）\n出力形式:\n{"pm":{"theme":"...","nextAction":"...","decision":"...","greeting":"..."},"se":{...},"uiux":{...},"db":{...},"qa":{...}}\n説明文やコードフェンスは付けないでください。',
      },
      {
        role: 'user',
        content: `プロジェクト名: ${projectName}\n\nこれまでの5体チームの会話:\n${excerpt(messages)}`,
      },
    ],
    {
      temperature: 0.2,
      thinking: false,
      maxTokens: 1600,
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

  const themes: Partial<Record<DevelopmentThemeExpert, GeneratedDevelopmentTheme>> = {};
  for (const key of THEME_KEYS) {
    const raw = (parsed as Record<string, unknown>)[key];
    if (typeof raw === 'string') {
      const theme = raw.trim().slice(0, 200);
      if (theme) {
        themes[key] = {
          theme,
          nextAction: theme,
          decision: `${theme} の最初の判断`,
          greeting: `「${theme}」を一緒に進めよう。`,
        };
      }
      continue;
    }
    if (typeof raw !== 'object' || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const theme = textValue(record.theme, '');
    if (!theme) continue;
    themes[key] = {
      theme,
      nextAction: textValue(record.nextAction ?? record.next_action, theme),
      decision: textValue(
        record.decision ?? record.decide,
        `${theme} の最初の判断`,
      ),
      greeting: textValue(
        record.greeting,
        `「${theme}」を一緒に進めよう。`,
      ),
    };
  }
  if (Object.keys(themes).length !== THEME_KEYS.length) {
    throw new Error('5 体分の開発テーマが揃いませんでした');
  }
  return themes;
}
