'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Download,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { CONDITION_LABEL } from '@/lib/workspace/experiment-conditions';
import type {
  ResearchData,
  RubricScores,
} from '@/lib/workspace/research-repository';

const RUBRIC_FIELDS = [
  { key: 'accuracy', label: '正確性' },
  { key: 'evidence', label: '根拠' },
  { key: 'comprehensiveness', label: '網羅性' },
  { key: 'consistency', label: '一貫性' },
] as const;

const DATE_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
});

function formatSeconds(value: number | null): string {
  if (value === null) return '—';
  const seconds = Math.round(value);
  return `${Math.floor(seconds / 60)}分${String(seconds % 60).padStart(2, '0')}秒`;
}

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`;
}

function formatDate(value: string | null): string {
  return value ? DATE_FORMATTER.format(new Date(value)) : '—';
}

function emptyRubric(): RubricScores {
  return { accuracy: 0, evidence: 0, comprehensiveness: 0, consistency: 0, note: '' };
}

function totalOf(rubric: RubricScores): number {
  return (
    ((rubric.accuracy + rubric.evidence + rubric.comprehensiveness + rubric.consistency) /
      16) *
    100
  );
}

export function ResearchDashboard({
  data,
  passcode,
}: {
  data: ResearchData;
  passcode: string;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rater, setRater] = useState<'R1' | 'R2'>('R1');
  const [rubric, setRubric] = useState<RubricScores>(emptyRubric);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const selected = useMemo(
    () => data.sessions.find((session) => session.sessionId === selectedId) ?? null,
    [data.sessions, selectedId],
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!selected) {
      setRubric(emptyRubric());
      return;
    }
    const existing = selected.evaluations[rater];
    setRubric(
      existing
        ? {
            accuracy: existing.accuracy,
            evidence: existing.evidence,
            comprehensiveness: existing.comprehensiveness,
            consistency: existing.consistency,
            note: existing.note,
          }
        : emptyRubric(),
    );
    setMessage(null);
  }, [selected, rater]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const taskAverages = useMemo(
    () =>
      [1, 2, 3, 4].map((taskNo) => {
        const list = data.sessions.filter(
          (session) => session.taskNo === taskNo && session.excluded === 'no',
        );
        const durations = list
          .map((session) => session.durationSec)
          .filter((value): value is number => value !== null);
        return {
          taskNo,
          n: list.length,
          avg: durations.length
            ? durations.reduce((sum, value) => sum + value, 0) / durations.length
            : null,
        };
      }),
    [data.sessions],
  );

  const addParticipant = async () => {
    setCreating(true);
    setMessage(null);
    try {
      const response = await fetch('/api/workspace/experiment/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error('参加者を作成できませんでした');
      const participant = (payload as { participant?: { code?: string } }).participant;
      setNewCode(participant?.code ?? null);
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '参加者を作成できませんでした');
    } finally {
      setCreating(false);
    }
  };

  const saveRubric = async () => {
    if (!selected) return;
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch('/api/workspace/research/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: selected.participantId,
          condition: selected.condition,
          rater,
          ...rubric,
          passcode: passcode || undefined,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error = (payload as { error?: { message?: string } } | null)?.error;
        throw new Error(error?.message ?? 'ルーブリックを保存できませんでした');
      }
      setMessage('ルーブリックを保存しました');
      router.refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : '保存に失敗しました');
    } finally {
      setSaving(false);
    }
  };

  const exportHref = (type: 'events' | 'summary') =>
    `/api/workspace/research/export?type=${type}${
      passcode ? `&passcode=${encodeURIComponent(passcode)}` : ''
    }`;

  return (
    <div
      aria-busy={saving || creating}
      className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">研究ダッシュボード</h2>
          <p className="mt-1 text-xs text-muted">
            被験者 {data.kpi.participants} 名 / セッション {data.sessions.length} 件
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void addParticipant()}
            disabled={creating}
            className="flex items-center gap-1 rounded bg-ink px-3 py-2 text-xs font-semibold text-surface disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden />
            )}
            被験者を追加
          </button>
          <a
            href={exportHref('events')}
            className="flex items-center gap-1 rounded border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-2"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            イベント CSV
          </a>
          <a
            href={exportHref('summary')}
            className="flex items-center gap-1 rounded border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-2"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            セッション要約 CSV
          </a>
        </div>
      </div>

      {newCode && (
        <p className="mt-3 rounded border border-teal bg-surface-2 px-3 py-2 text-sm text-ink">
          参加者コード <strong>{newCode}</strong> を発行しました。紙または口頭で被験者に伝えてください。
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-ink-2">
          {message}
        </p>
      )}

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: '登録被験者', value: `${data.kpi.participants} 名` },
          { label: '完了セッション', value: `${data.kpi.completedSessions} 件` },
          { label: '平均所要時間', value: formatSeconds(data.kpi.avgDurationSec) },
          {
            label: 'SUS 平均',
            value: data.kpi.susAvg === null ? '—' : `${data.kpi.susAvg} / 100`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-lg border border-line bg-surface p-4">
            <p className="text-[11px] font-semibold text-muted">{kpi.label}</p>
            <p className="mt-2 text-xl font-bold tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </section>

      {data.sessions.length === 0 ? (
        <section className="mt-6 rounded-lg border border-dashed border-line bg-surface p-10 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-faint" aria-hidden />
          <p className="mt-3 text-sm font-semibold">まだセッションがありません</p>
          <p className="mt-1 text-xs text-muted">
            被験者を追加し、/experiment で実験を開始すると、ここに集計が表示されます。
          </p>
        </section>
      ) : (
        <>
          <section className="mt-6 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold">条件別の比較</h2>
            <div className="mt-4 space-y-4">
              {data.conditions.map((condition) => (
                <div key={condition.condition}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold">
                      {condition.condition}: {CONDITION_LABEL[condition.condition]}
                      <span className="ml-2 font-normal text-muted">
                        n={condition.n} / 完了{condition.completed}
                      </span>
                    </span>
                    <span className="text-muted">
                      ルーブリック {condition.rubric === null ? '—' : `${condition.rubric}%`} /
                      引用カバレッジ {formatPercent(condition.coverage)}
                    </span>
                  </div>
                  <div className="mt-1 space-y-1">
                    <div className="h-2 rounded bg-surface-2">
                      <div
                        className="h-2 rounded bg-blue"
                        style={{ width: `${Math.min(100, condition.rubric ?? 0)}%` }}
                      />
                    </div>
                    <div className="h-2 rounded bg-surface-2">
                      <div
                        className="h-2 rounded bg-teal"
                        style={{ width: `${Math.min(100, (condition.coverage ?? 0) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-muted">
              青=ルーブリック平均、緑=引用カバレッジ。n は条件のセッション数です。
            </p>
          </section>

          <section className="mt-6 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold">工程別滞在時間（課題ごとの平均）</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {taskAverages.map((task) => (
                <div key={task.taskNo} className="rounded border border-line bg-surface-2 p-3">
                  <p className="text-xs font-semibold">課題{task.taskNo}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatSeconds(task.avg)}
                  </p>
                  <p className="text-[11px] text-muted">n={task.n}（外れ値除外）</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted">
              600秒超・中断・質問0件は外れ値として集計から除外しています。
            </p>
          </section>


          <section className="mt-6 rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">セッション一覧</h2>
              <p className="mt-1 text-[11px] text-muted">
                行を押すと詳細とルーブリック入力を表示します。
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">参加者</th>
                    <th className="px-3 py-2 font-semibold">条件</th>
                    <th className="px-3 py-2 font-semibold">課題</th>
                    <th className="px-3 py-2 font-semibold">状態</th>
                    <th className="px-3 py-2 font-semibold">所要</th>
                    <th className="px-3 py-2 font-semibold">質問</th>
                    <th className="px-3 py-2 font-semibold">引用</th>
                    <th className="px-3 py-2 font-semibold">カバレッジ</th>
                    <th className="px-3 py-2 font-semibold">SUS</th>
                    <th className="px-3 py-2 font-semibold">評価</th>
                    <th className="px-3 py-2 font-semibold">日時</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sessions.map((session) => (
                    <tr
                      key={session.sessionId}
                      className={`cursor-pointer border-t border-line hover:bg-surface-2 ${
                        session.sessionId === selectedId ? 'bg-violet-soft' : ''
                      }`}
                      onClick={() => {
                        setSelectedId(session.sessionId);
                        setRater('R1');
                      }}
                    >
                      <td className="px-3 py-2 font-semibold">
                        {session.participantCode}
                        {session.pilot ? (
                          <span className="ml-1 rounded bg-amber-soft px-1 py-0.5 text-[9px] font-medium text-amber">
                            予備
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">{session.condition}</td>
                      <td className="px-3 py-2">{session.taskNo}</td>
                      <td className="px-3 py-2">{session.status}</td>
                      <td className="px-3 py-2 tabular-nums">{formatSeconds(session.durationSec)}</td>
                      <td className="px-3 py-2 tabular-nums">{session.questions}</td>
                      <td className="px-3 py-2 tabular-nums">{session.citations}</td>
                      <td className="px-3 py-2 tabular-nums">{formatPercent(session.coverage)}</td>
                      <td className="px-3 py-2 tabular-nums">{session.sus ?? '—'}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {session.rubricTotal === null ? '—' : `${session.rubricTotal}%`}
                      </td>
                      <td className="px-3 py-2 text-muted">{formatDate(session.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}


      {selected && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-ink/30"
          role="dialog"
          aria-modal="true"
          aria-label="セッション詳細"
          onClick={() => setSelectedId(null)}
        >
          <aside
            className="h-full w-full max-w-md overflow-y-auto bg-surface p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-muted">セッション詳細</p>
                <h2 className="text-lg font-bold">
                  {selected.participantCode} / 条件{selected.condition} / 課題{selected.taskNo}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {CONDITION_LABEL[selected.condition]} ・ {formatDate(selected.startedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="詳細を閉じる"
                className="rounded p-1 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
              {[
                ['状態', selected.status],
                ['所要', formatSeconds(selected.durationSec)],
                ['質問', `${selected.questions} 件`],
                ['引用', `${selected.citations} 件`],
                ['カバレッジ', formatPercent(selected.coverage)],
                ['SUS', selected.sus === null ? '—' : `${selected.sus}`],
                ['区分', selected.pilot ? '予備（分析除外）' : selected.excluded === 'yes' ? '除外' : '採用'],
                [
                  'R1 / R2',
                  `${selected.evaluations.R1?.total ?? '—'} / ${
                    selected.evaluations.R2?.total ?? '—'
                  }`,
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded border border-line bg-surface-2 p-2">
                  <dt className="text-[10px] text-muted">{label}</dt>
                  <dd className="mt-0.5 font-semibold">{value}</dd>
                </div>
              ))}
            </dl>

            {selected.evaluations.R1 && selected.evaluations.R2 &&
              Math.abs(selected.evaluations.R1.total - selected.evaluations.R2.total) >= 2 && (
                <p className="mt-3 flex items-start gap-2 rounded border border-amber bg-surface-2 p-2 text-xs text-amber">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  R1 と R2 の評価差が2点以上です。要協議。
                </p>
              )}

            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">ルーブリック入力</h3>
                <div className="flex gap-1">
                  {(['R1', 'R2'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRater(value)}
                      className={`rounded px-2 py-1 text-xs font-semibold ${
                        rater === value
                          ? 'bg-ink text-surface'
                          : 'border border-line text-ink-2'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>


              <div className="mt-3 space-y-2">
                {RUBRIC_FIELDS.map((field) => (
                  <label
                    key={field.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span>{field.label}</span>
                    <select
                      value={rubric[field.key]}
                      onChange={(event) =>
                        setRubric((previous) => ({
                          ...previous,
                          [field.key]: Number(event.target.value),
                        }))
                      }
                      className="rounded border border-line bg-surface-2 px-2 py-1 text-xs text-ink"
                    >
                      {[0, 1, 2, 3, 4].map((score) => (
                        <option key={score} value={score}>
                          {score}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <textarea
                  value={rubric.note}
                  onChange={(event) =>
                    setRubric((previous) => ({ ...previous, note: event.target.value }))
                  }
                  rows={3}
                  placeholder="メモ（任意）"
                  className="w-full rounded border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink"
                />
              </div>
              <p className="mt-2 text-[11px] text-muted">
                暫定スコア: {Math.round(totalOf(rubric))}%（4観点×0〜4）
              </p>
              <button
                type="button"
                onClick={() => void saveRubric()}
                disabled={saving}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded bg-ink px-3 py-2 text-xs font-semibold text-surface disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                )}
                {rater} を保存
              </button>
              {message && (
                <p role="status" className="mt-2 text-xs text-ink-2">
                  {message}
                </p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

