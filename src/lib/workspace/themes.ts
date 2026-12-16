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
  decision: string | null;
  next_decision: string | null;
  ready_for_next: boolean;
  decision_options: unknown;
  greeting: string | null;
  step_name: string | null;
  source_conversation_id: string | null;
  updated_at: Date | string;
};

function toTheme(row: ThemeRow): DevelopmentTheme {
  return {
    expertKey: row.expert_key as DevelopmentThemeExpert,
    theme: row.theme,
    decision: row.decision,
    nextDecision: row.next_decision,
    readyForNext: Boolean(row.ready_for_next),
    decisionOptions: Array.isArray(row.decision_options)
      ? row.decision_options.filter((item): item is string => typeof item === 'string')
      : [],
    greeting: row.greeting,
    stepName: row.step_name,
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
    `SELECT expert_key, theme, decision, next_decision, ready_for_next, decision_options, greeting, step_name,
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
  stepName: string,
): Promise<void> {
  for (const expertKey of THEME_KEYS) {
    const theme = themes[expertKey];
    if (!theme?.theme.trim()) continue;
    await query(
      `INSERT INTO ws_development_themes
         (project_id, expert_key, theme, decision, next_decision, ready_for_next,
          decision_options, greeting, step_name, source_conversation_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
       ON CONFLICT (project_id, expert_key)
       DO UPDATE SET theme = EXCLUDED.theme,
                     next_action = null,
                     decision = EXCLUDED.decision,
                     next_decision = EXCLUDED.next_decision,
                     ready_for_next = EXCLUDED.ready_for_next,
                     decision_options = EXCLUDED.decision_options,
                     greeting = EXCLUDED.greeting,
                     step_name = EXCLUDED.step_name,
                     source_conversation_id = EXCLUDED.source_conversation_id,
                     updated_at = now()`,
      [
        projectId,
        expertKey,
        theme.theme.trim(),
        theme.decision.trim() || null,
        theme.nextDecision.trim() || null,
        theme.readyForNext,
        JSON.stringify(theme.decisionOptions),
        theme.greeting.trim() || null,
        stepName || null,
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

function stripSequenceLabel(value: string, labels: readonly string[]): string {
  let result = value.trim();
  for (const label of labels) {
    if (result.startsWith(label)) {
      result = result
        .slice(label.length)
        .replace(/^[、。：:\s]+/u, '')
        .trim();
      break;
    }
  }
  return result;
}

export async function generateDevelopmentThemes(
  projectName: string,
  messages: WorkspaceChatMessage[],
  stepName: string,
  nextStepName: string,
): Promise<Partial<Record<DevelopmentThemeExpert, GeneratedDevelopmentTheme>>> {
  const result = await chatCompletion(
    [
      {
        role: 'system',
        content:
          'あなたはプロジェクトマネージャーです。5体チームの会話をもとに、次に各専門AIが担当する開発テーマを作ってください。専門用語を避け、中学生にも伝わるやさしい日本語にしてください。今の開発工程で必要な提案になるよう、今の工程で決めること・次に進むために必要なことに絞り、前の工程の話を繰り返さないでください。各AIについて次の5項目を、必ずJSONだけで出力してください。\n- theme: 開発テーマ（1文、80文字以内）\n- decision: 「まずは」決めること（話し言葉で1文、80文字以内。値に「まずは」は書かない。「合格ライン」という言葉は使わない。数字で決める場合は「合格の条件」のように具体的に書く）\n- nextDecision: 「まずは」が決まった後、「次は」決めること（話し言葉で1文、80文字以内。値に「次は」は書かない。次の工程につながる内容）\n- decisionOptions: decision を数字で選ぶ場合の選択肢。数字と単位を入れた短い文を2〜4個。数字で選ばない場合は []。例: ["3秒以内", "5秒以内", "10秒以内"]\n- greeting: 画面を開いたときにそのAIが話しかける第一声（話し言葉で2文以内、100文字以内。例:「PMだよ。まずはここから一緒に進めよう」）\n出力形式:\n{"pm":{"theme":"...","decision":"...","nextDecision":"...","decisionOptions":[],"greeting":"..."},"se":{...},"uiux":{...},"db":{...},"qa":{...}}\n説明文やコードフェンスは付けないでください。',
      },
      {
        role: 'user',
        content: `プロジェクト名: ${projectName}\n現在の開発工程: ${stepName}\n次の開発工程: ${nextStepName}\n\nこれまでの5体チームの会話:\n${excerpt(messages)}`,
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
          decision: `${theme} の最初の判断`,
          nextDecision: `${theme} の次の判断`,
          readyForNext: false,
          greeting: `「${theme}」を一緒に進めよう。`,
          decisionOptions: [],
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
      decision: stripSequenceLabel(
        textValue(
          record.decision ?? record.decide,
          `${theme} の最初の判断`,
        ),
        ['まずは'],
      ),
      nextDecision: stripSequenceLabel(
        textValue(
          record.nextDecision ?? record.next_decision,
          `${theme} を進める準備をしよう`,
        ),
        ['次は'],
      ),
      readyForNext: false,
      greeting: textValue(
        record.greeting,
        `「${theme}」を一緒に進めよう。`,
      ),
      decisionOptions: Array.isArray(record.decisionOptions)
        ? record.decisionOptions
            .filter((value): value is string => typeof value === 'string')
            .map((value) => value.trim())
            .filter(Boolean)
            .slice(0, 4)
        : [],
    };
  }
  if (Object.keys(themes).length !== THEME_KEYS.length) {
    throw new Error('5 体分の開発テーマが揃いませんでした');
  }
  return themes;
}

const ROLE_LABEL: Record<DevelopmentThemeExpert, string> = {
  pm: 'PM AI',
  se: 'SE AI',
  uiux: 'UI/UX AI',
  db: 'DB AI',
  qa: 'QA AI',
};

export async function generateExpertProposal(input: {
  projectName: string;
  expertKey: DevelopmentThemeExpert;
  stepName: string;
  nextStepName: string;
  theme: string;
  messages: WorkspaceChatMessage[];
}): Promise<GeneratedDevelopmentTheme> {
  const result = await chatCompletion(
    [
      {
        role: 'system',
        content:
          'あなたはAIvengersの専門AIです。入力欄の上に出す提案を、会話の最新の応答に合わせて更新してください。やさしい日本語で、専門用語を避け、中学生にも伝わる言い方にしてください。JSONだけを出力し、説明文やコードフェンスは付けないでください。\n各項目:\n- theme: 開発テーマ（現在のテーマを維持してよい）\n- decision: 今の会話で「まずは」決めること（話し言葉で1文、80文字以内。値に「まずは」は書かない。「合格ライン」は使わず、数字で決める場合は「合格の条件」のように具体的に書く）\n- nextDecision: 「まずは」が決まった後、「次は」決めること（話し言葉で1文、80文字以内。値に「次は」は書かない）\n- decisionOptions: decision を数字で選ぶ場合の選択肢。数字と単位を入れた短い文を2〜4個。数字で選ばない場合は []\n- greeting: 画面で話しかける第一声（話し言葉で2文以内）\n- readyForNext: このAIの担当範囲で決めることが十分まとまり、次のAIに進んでよければ true。まだ決めること・確認が残っている、またはユーザーがまだ選んでいない場合は false\n出力形式:\n{"theme":"...","decision":"...","nextDecision":"...","decisionOptions":[],"greeting":"...","readyForNext":false}',
      },
      {
        role: 'user',
        content: `プロジェクト名: ${input.projectName}\n現在の担当: ${ROLE_LABEL[input.expertKey]}\n現在の工程: ${input.stepName}\n次の工程: ${input.nextStepName}\n開発テーマ: ${input.theme}\n\nこれまでの会話:\n${excerpt(input.messages)}`,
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
    throw new Error('AI提案の JSON を取得できませんでした');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('AI提案の JSON を解析できませんでした');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('AI提案の形式が正しくありません');
  }
  const record = parsed as Record<string, unknown>;
  const theme = textValue(record.theme, input.theme);
  const decision = stripSequenceLabel(
    textValue(record.decision ?? record.decide, '次に決めることを整理しよう'),
    ['まずは'],
  );
  const nextDecision = stripSequenceLabel(
    textValue(
      record.nextDecision ?? record.next_decision,
      '次の工程に向けて準備をしよう',
    ),
    ['次は'],
  );
  return {
    theme: theme || input.theme,
    decision,
    nextDecision,
    readyForNext: record.readyForNext === true,
    decisionOptions: Array.isArray(record.decisionOptions)
      ? record.decisionOptions
          .filter((value): value is string => typeof value === 'string')
          .map((value) => value.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [],
    greeting: textValue(
      record.greeting,
      `${ROLE_LABEL[input.expertKey]}だよ。最新の回答をもとに、次に決めることを整理したよ。`,
    ),
  };
}
