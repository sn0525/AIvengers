'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Clock, Loader2, LogOut, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/workspace/ConfirmDialog';
import { SkipLink } from '@/components/workspace/SkipLink';
import {
  useChatStream,
  type ChatFinishResult,
} from '@/hooks/useChatStream';
import type { WorkspaceCitation } from '@/lib/workspace/rag-types';
import type { WorkspaceChatMessage } from '@/lib/workspace/chat-types';
import {
  CONDITION_DESCRIPTION,
  CONDITION_LABEL,
  QUESTION_HINTS,
  TASK_PROMPT,
  TASK_TITLE,
  type ExperimentCondition,
  type ExperimentTaskNo,
} from '@/lib/workspace/experiment-conditions';
import { SUS_QUESTIONS } from '@/lib/workspace/sus';
import {
  recordExperimentEvent,
  startExperimentEventQueue,
} from '@/lib/workspace/experiment-client';

type SessionStatus = 'pending' | 'active' | 'completed' | 'aborted';

type ExperimentSession = {
  id: string;
  participantId: string;
  condition: ExperimentCondition;
  taskNo: ExperimentTaskNo;
  position: number;
  status: SessionStatus;
  startedAt: string | null;
  endedAt: string | null;
  questionCount: number;
  conversationId: string | null;
};

type ParticipantDetail = {
  projectId: string;
  participant: { id: string; code: string; orderIndex: number };
  sessions: ExperimentSession[];
  nextSession: ExperimentSession | null;
  sus: { score: number; answers: number[] } | null;
};

type Step = 'code' | 'consent' | 'instruction' | 'task' | 'sus' | 'done';
type ChatLine = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: WorkspaceCitation[];
};

const CODE_STORAGE_KEY = 'aiv_experiment_participant';
const CONSENT_STORAGE_KEY = 'aiv_experiment_consent';

function consentStorageKey(code: string): string {
  return `${CONSENT_STORAGE_KEY}:${code}`;
}
const TASK_SECONDS = 360;
const MAX_QUESTIONS = 10;

const STATUS_LABEL: Record<SessionStatus, string> = {
  pending: '待機',
  active: '実施中',
  completed: '完了',
  aborted: '中断',
};

const STATUS_CLASS: Record<SessionStatus, string> = {
  pending: 'text-muted',
  active: 'text-blue',
  completed: 'text-teal',
  aborted: 'text-rose',
};

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function errorMessage(value: unknown, fallback: string): string {
  if (typeof value !== 'object' || value === null) return fallback;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return fallback;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : fallback;
}

export default function ExperimentPage() {
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState('');
  const [detail, setDetail] = useState<ParticipantDetail | null>(null);
  const [current, setCurrent] = useState<ExperimentSession | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [questionCount, setQuestionCount] = useState(0);
  const [remaining, setRemaining] = useState(TASK_SECONDS);
  const [input, setInput] = useState('');
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [susAnswers, setSusAnswers] = useState<number[]>(
    Array.from({ length: 10 }, () => 0),
  );
  const [susScore, setSusScore] = useState<number | null>(null);
  const [abortOpen, setAbortOpen] = useState(false);
  const [purged, setPurged] = useState(0);
  const autoEndedRef = useRef(false);
  const instructionLoggedRef = useRef(false);
  const susStartedRef = useRef(false);
  const participantCodeRef = useRef('');
  const completeTaskRef = useRef<(reason: 'done' | 'timeout') => void>(
    () => {},
  );

  const condition = current?.condition ?? 'A';
  const chat = useChatStream({
    conversationId: conversationId ?? '',
    projectId,
    expertId: 'architect',
    mode: condition === 'D' ? 'multi' : 'single',
    useRag: condition === 'C' || condition === 'D',
    experimentSessionId: current?.id ?? null,
    onFinish: (result: ChatFinishResult) => handleFinish(result),
  });

  async function fetchParticipant(codeValue: string): Promise<ParticipantDetail | null> {
    const response = await fetch(
      `/api/workspace/experiment/participants/${encodeURIComponent(codeValue)}`,
    );
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      throw new Error(errorMessage(payload, 'コードを確認してください'));
    }
    return (await response.json()) as ParticipantDetail;
  }

  function applyParticipant(data: ParticipantDetail) {
    const participantChanged =
      participantCodeRef.current !== data.participant.code;
    participantCodeRef.current = data.participant.code;
    if (participantChanged) {
      instructionLoggedRef.current = false;
      susStartedRef.current = false;
      setConsentChecked(false);
    }
    setDetail(data);
    setProjectId(data.projectId);
    const next = data.nextSession;
    setCurrent(next);
    setConversationId(next?.conversationId ?? null);
    setQuestionCount(next?.questionCount ?? 0);
    setLines([]);
    setInput('');
    setSusAnswers(Array.from({ length: 10 }, () => 0));
    setSusScore(data.sus?.score ?? null);
    autoEndedRef.current = false;
    if (data.sus) {
      setSusScore(data.sus.score);
      setStep('done');
      return;
    }
    if (next?.status === 'active') {
      setStep('task');
      return;
    }
    if (!next) {
      setStep('sus');
      return;
    }
    const consented =
      window.sessionStorage.getItem(
        consentStorageKey(data.participant.code),
      ) === '1';
    setStep(consented ? 'instruction' : 'consent');
  }

  const loadByCode = useCallback(async (codeValue: string) => {
    setBusy(true);
    setError(null);
    try {
      const data = await fetchParticipant(codeValue);
      if (!data) throw new Error('コードを確認してください');
      window.sessionStorage.setItem(CODE_STORAGE_KEY, data.participant.code);
      setCode(data.participant.code);
      applyParticipant(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'コードを確認してください');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const stopQueue = startExperimentEventQueue();
    const storedCode = window.sessionStorage.getItem(CODE_STORAGE_KEY);
    if (storedCode) void loadByCode(storedCode);
    return stopQueue;
  }, [loadByCode]);

  useEffect(() => {
    if (!current || current.status !== 'active' || !current.startedAt) {
      setRemaining(TASK_SECONDS);
      return;
    }
    const endAt = new Date(current.startedAt).getTime() + TASK_SECONDS * 1000;
    const tick = () => {
      const left = Math.max(0, Math.floor((endAt - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !autoEndedRef.current) {
        autoEndedRef.current = true;
        completeTaskRef.current('timeout');
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [current]);

  useEffect(() => {
    if (!current || current.status !== 'active') return;
    const sendHeartbeat = () => {
      recordExperimentEvent(current.id, 'heartbeat', 'task', {
        visible: document.visibilityState === 'visible',
      });
    };
    const timer = window.setInterval(sendHeartbeat, 60_000);
    return () => window.clearInterval(timer);
  }, [current]);

  // リロード時、進行中セッションの会話履歴を DB から復元する。
  useEffect(() => {
    if (step !== 'task' || !conversationId) return;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(
          `/api/workspace/conversations/${conversationId}`,
        );
        if (!response.ok) return;
        const payload = (await response.json()) as {
          messages?: WorkspaceChatMessage[];
        };
        const restored = (payload.messages ?? []).flatMap((message) =>
          message.role === 'user' || message.role === 'assistant'
            ? [
                {
                  id: message.id,
                  role: message.role,
                  content: message.content,
                  citations: message.citations ?? [],
                },
              ]
            : [],
        );
        if (cancelled || restored.length === 0) return;
        setLines((previous) => (previous.length > 0 ? previous : restored));
      } catch {
        // 履歴が取れなくても課題は続行できる
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [step, conversationId]);

  useEffect(() => {
    if (step !== 'instruction' || instructionLoggedRef.current || !detail) {
      return;
    }
    instructionLoggedRef.current = true;
    const sessionId = current?.id ?? detail.sessions[0]?.id;
    if (sessionId) {
      recordExperimentEvent(sessionId, 'instruction_viewed', 'instruction', {
        seconds: 0,
      });
    }
  }, [step, detail, current]);

  useEffect(() => {
    if (step !== 'sus' || susStartedRef.current || !detail) return;
    susStartedRef.current = true;
    const sessionId = detail.sessions.at(-1)?.id;
    if (sessionId) {
      recordExperimentEvent(sessionId, 'sus_started', 'sus', {});
    }
  }, [step, detail]);

  useEffect(() => {
    if (!chat.runId || !current) return;
    recordExperimentEvent(current.id, 'answer_started', 'task', {
      runId: chat.runId,
    });
  }, [chat.runId, current]);


  const handleStartTask = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/workspace/experiment/sessions/${current.id}/start`,
        { method: 'POST' },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload, '課題を開始できませんでした'));
        return;
      }
      const record = payload as {
        session?: ExperimentSession;
        conversationId?: string;
        projectId?: string;
      };
      if (!record.session || !record.conversationId) {
        setError('課題の開始応答を読み取れませんでした');
        return;
      }
      setCurrent({
        ...record.session,
        questionCount: current.questionCount,
        conversationId: record.conversationId,
      });
      setConversationId(record.conversationId);
      if (record.projectId) setProjectId(record.projectId);
      setLines([]);
      setInput('');
      autoEndedRef.current = false;
      recordExperimentEvent(current.id, 'session_start', 'task', {
        condition: current.condition,
        taskNo: current.taskNo,
      });
      recordExperimentEvent(current.id, 'task_start', 'task', {
        condition: current.condition,
        taskNo: current.taskNo,
        position: current.position,
      });
      setStep('task');
    } catch {
      setError('課題を開始できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const completeTask = useCallback(
    async (reason: 'done' | 'timeout') => {
      if (!current) return;
      setBusy(true);
      setError(null);
      recordExperimentEvent(current.id, 'task_end', 'task', {
        condition: current.condition,
        taskNo: current.taskNo,
        position: current.position,
        reason,
      });
      try {
        const response = await fetch(
          `/api/workspace/experiment/sessions/${current.id}/complete`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason }),
          },
        );
        if (!response.ok) {
          const payload: unknown = await response.json().catch(() => null);
          setError(errorMessage(payload, '課題を終了できませんでした'));
          return;
        }
        if (!detail) return;
        const updated = await fetchParticipant(detail.participant.code);
        if (!updated) return;
        setDetail(updated);
        const next = updated.nextSession;
        setCurrent(next);
        setConversationId(next?.conversationId ?? null);
        setQuestionCount(next?.questionCount ?? 0);
        setLines([]);
        setInput('');
        autoEndedRef.current = false;
        setStep(next ? 'task' : 'sus');
      } catch {
        setError('課題を終了できませんでした');
      } finally {
        setBusy(false);
      }
    },
    [current, detail],
  );
  useEffect(() => {
    completeTaskRef.current = (reason) => {
      void completeTask(reason);
    };
  }, [completeTask]);


  function handleFinish(result: ChatFinishResult) {
    if (result.status === 'error') {
      setError('回答の生成に失敗しました。もう一度お試しください。');
      return;
    }
    if (!result.content.trim()) return;
    const expertId =
      condition === 'A'
        ? 'general'
        : condition === 'D'
          ? 'integrator'
          : 'architect';
    setLines((previous) => [
      ...previous,
      {
        id: `answer-${crypto.randomUUID()}`,
        role: 'assistant',
        content: result.content,
        citations: result.citations,
      },
    ]);
    if (current) {
      recordExperimentEvent(current.id, 'answer_completed', 'task', {
        runId: result.runId ?? '',
        latencyMs: result.usage?.latencyMs ?? 0,
        citationCount: result.citations.length,
        coverage: result.coverage?.ratio ?? 0,
        tokensIn: result.usage?.promptTokens ?? 0,
        tokensOut: result.usage?.completionTokens ?? 0,
        expertId,
      });
    }
  }

  const handleAsk = () => {
    const text = input.trim();
    if (
      !current ||
      !conversationId ||
      chat.isStreaming ||
      questionCount >= MAX_QUESTIONS ||
      !text
    ) {
      return;
    }
    setError(null);
    const expertId =
      condition === 'A'
        ? 'general'
        : condition === 'D'
          ? 'integrator'
          : 'architect';
    recordExperimentEvent(current.id, 'question_submitted', 'task', {
      promptLength: text.length,
      expertId,
      mode: condition === 'D' ? 'multi' : 'single',
      useRag: condition === 'C' || condition === 'D',
      useMulti: condition === 'D',
    });
    setLines((previous) => [
      ...previous,
      { id: `question-${crypto.randomUUID()}`, role: 'user', content: text, citations: [] },
    ]);
    setQuestionCount((count) => count + 1);
    setInput('');
    void chat.send(text);
  };

  const handleConsent = () => {
    if (!consentChecked || !detail) return;
    window.sessionStorage.setItem(
      consentStorageKey(detail.participant.code),
      '1',
    );
    const sessionId = detail.sessions[0]?.id;
    if (sessionId) {
      recordExperimentEvent(sessionId, 'consent_given', 'consent', {
        consentVersion: '1.0',
      });
    }
    setStep('instruction');
  };

  const handleInstructionDone = () => {
    if (!current) {
      setStep('sus');
      return;
    }
    setStep('task');
  };

  const handleSus = async () => {
    if (!detail || susAnswers.some((answer) => answer === 0)) {
      setError('SUS の10問すべてに回答してください');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/experiment/sus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: detail.participant.id,
          answers: susAnswers,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload, 'SUS を保存できませんでした'));
        return;
      }
      const score = Number((payload as { score?: number }).score ?? 0);
      const lastSessionId = detail.sessions.at(-1)?.id;
      if (lastSessionId) {
        recordExperimentEvent(lastSessionId, 'sus_submitted', 'sus', { score });
        const totalSeconds = detail.sessions.reduce((total, session) => {
          if (!session.startedAt || !session.endedAt) return total;
          return (
            total +
            Math.max(
              0,
              Math.round(
                (new Date(session.endedAt).getTime() -
                  new Date(session.startedAt).getTime()) /
                  1000,
              ),
            )
          );
        }, 0);
        recordExperimentEvent(lastSessionId, 'session_end', 'done', {
          totalSeconds,
        });
      }
      setSusScore(score);
      setStep('done');
    } catch {
      setError('SUS を保存できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const handleAbort = async () => {
    setAbortOpen(false);
    if (!detail) return;
    const sessionId = current?.id ?? detail.sessions[0]?.id;
    if (sessionId) {
      recordExperimentEvent(sessionId, 'session_aborted', step, {
        atStep: step,
      });
    }
    if (current?.status === 'active') {
      await fetch(
        `/api/workspace/experiment/sessions/${current.id}/complete`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'aborted' }),
        },
      ).catch(() => {});
    }
    if (detail) {
      window.sessionStorage.removeItem(
        consentStorageKey(detail.participant.code),
      );
    }
    window.sessionStorage.removeItem(CONSENT_STORAGE_KEY);
    setError('中断しました。ここまでの記録は保存されています。');
    setStep('done');
  };

  const handlePurge = async () => {
    if (!detail) return;
    let deleted = 0;
    for (const session of detail.sessions) {
      try {
        const response = await fetch(
          `/api/workspace/experiment/sessions/${session.id}/purge`,
          { method: 'POST' },
        );
        if (response.ok) {
          const payload = (await response.json()) as { deleted?: number };
          deleted += payload.deleted ?? 0;
        }
      } catch {
        // 削除失敗は操作を止めない
      }
    }
    setPurged(deleted);
    setConversationId(null);
    setLines([]);
  };

  const handleOpenCitation = (marker: number) => {
    if (!current) return;
    recordExperimentEvent(current.id, 'citation_opened', 'task', { marker });
  };


  const header = (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <ShieldCheck className="h-4 w-4 text-blue" aria-hidden />
        <span className="text-sm font-semibold text-ink">AIvengers 実験</span>
        {detail && (
          <span className="rounded bg-surface-2 px-2 py-1 text-xs text-ink-2">
            {detail.participant.code}
          </span>
        )}
        {current && (
          <span className="hidden text-xs text-muted sm:inline">
            {CONDITION_LABEL[current.condition]} / 課題{current.taskNo}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {step === 'task' && current?.status === 'active' && (
            <span
              className="flex items-center gap-1 rounded bg-surface-2 px-2 py-1 text-sm font-semibold tabular-nums text-ink"
              aria-live="off"
            >
              <Clock className="h-4 w-4" aria-hidden />
              {formatClock(remaining)}
            </span>
          )}
          {step !== 'code' && step !== 'done' && (
            <button
              type="button"
              onClick={() => setAbortOpen(true)}
              className="flex items-center gap-1 rounded border border-line px-2 py-1 text-xs text-muted hover:text-rose"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              中断
            </button>
          )}
        </div>
      </div>
    </header>
  );

  return (
    <main id="experiment-main" tabIndex={-1} className="min-h-dvh bg-paper text-ink">
      <SkipLink href="#experiment-main" />
      {header}
      {step === 'code' && (
        <section className="mx-auto max-w-xl px-4 py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue">
            Experiment
          </p>
          <h1 className="mt-2 text-2xl font-bold">被験者実験</h1>
          <p className="mt-3 text-sm leading-6 text-ink-2">
            実験者から渡された参加者コードを入力してください。コードは実験者のみが発行します。
          </p>
          <form
            className="mt-7 rounded-lg border border-line bg-surface p-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) void loadByCode(code.trim().toUpperCase());
            }}
          >
            <label htmlFor="participant-code" className="text-sm font-semibold">
              参加者コード
            </label>
            <input
              id="participant-code"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="P01"
              autoComplete="off"
              className="mt-2 w-full rounded border border-line bg-surface-2 px-3 py-2 text-base tracking-widest text-ink outline-none focus:ring-2 focus:ring-blue"
            />
            {error && (
              <p role="alert" className="mt-3 text-sm text-rose">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !code.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              実験をはじめる
            </button>
          </form>
          <p className="mt-4 text-xs leading-5 text-muted">
            質問本文・回答本文は研究用イベントや CSV には保存されません。
          </p>
        </section>
      )}


      {step === 'consent' && detail && (
        <section className="mx-auto max-w-2xl px-4 py-10">
          <h1 className="text-xl font-bold">研究参加の同意</h1>
          <div className="mt-5 rounded-lg border border-line bg-surface p-5 text-sm leading-7 text-ink-2">
            <p>この実験は、AI との対話支援が設計課題の遂行に与える影響を調べる研究です。</p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              <li>参加は任意で、いつでも中断できます。中断しても不利益はありません。</li>
              <li>4 つの課題を各 6 分以内で実施し、最後にアンケート（SUS）に回答します。</li>
              <li>各課題で AI への質問は 10 回までです。</li>
              <li>会話本文は実験の分析用イベントや CSV には保存しません。</li>
              <li>記録するのは操作時刻・質問回数・引用数などの数値情報です。</li>
              <li>氏名・学籍番号・メールアドレスは入力しないでください。</li>
              <li>会話履歴は実験後に削除できます。</li>
              <li>結果は統計的に処理し、個人が特定される形では公表しません。</li>
            </ul>
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-lg border border-line bg-surface p-4 text-sm">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(event) => setConsentChecked(event.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>上記の説明を読み、研究への参加に同意します。</span>
          </label>
          {error && <p role="alert" className="mt-3 text-sm text-rose">{error}</p>}
          <button
            type="button"
            onClick={handleConsent}
            disabled={!consentChecked}
            className="mt-5 w-full rounded bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50"
          >
            同意して教示へ
          </button>
        </section>
      )}

      {step === 'instruction' && detail && (
        <section className="mx-auto max-w-3xl px-4 py-10">
          <h1 className="text-xl font-bold">教示</h1>
          <p className="mt-2 text-sm text-ink-2">
            これから 4 つの設計課題に取り組みます。各課題の制限時間は 6 分です。
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">目的</h2>
              <p className="mt-2 text-xs leading-6 text-muted">
                仕様の抜け・トレードオフ・リスク・実装手順を、AI と相談しながら整理します。
              </p>
            </div>
            <div className="rounded-lg border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">評価</h2>
              <p className="mt-2 text-xs leading-6 text-muted">
                正確性・根拠・網羅性・一貫性の 4 観点で、実験者が回答を評価します。
              </p>
            </div>
            <div className="rounded-lg border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">ルール</h2>
              <p className="mt-2 text-xs leading-6 text-muted">
                1 課題あたり質問は 10 回まで。時間切れになると自動で保存されます。
              </p>
            </div>
          </div>
          <div className="mt-6 rounded-lg border border-line bg-surface-2 p-4 text-sm leading-6 text-ink-2">
            <p>回答は日本語で、箇条書きを使って簡潔にまとめてください。</p>
            <p className="mt-1">次の課題に進むと、前の課題には戻れません。</p>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-rose">{error}</p>}
          <button
            type="button"
            onClick={handleInstructionDone}
            className="mt-6 w-full rounded bg-ink px-4 py-2 text-sm font-semibold text-surface"
          >
            最初の課題へ
          </button>
        </section>
      )}


      {step === 'task' && detail && current && (
        <section
          aria-busy={busy || chat.isStreaming}
          className="mx-auto max-w-6xl px-4 py-5"
        >
          <div className="grid gap-4 lg:grid-cols-[170px_minmax(0,1fr)_230px]">
            <aside className="hidden lg:block">
              <h2 className="text-xs font-semibold text-muted">進行</h2>
              <ol className="mt-3 space-y-2">
                {detail.sessions.map((session) => (
                  <li
                    key={session.id}
                    className={`rounded border p-2 text-xs ${
                      session.id === current.id
                        ? 'border-blue bg-violet-soft'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">課題{session.taskNo}</span>
                      <span className={STATUS_CLASS[session.status]}>
                        {STATUS_LABEL[session.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-muted">条件 {session.condition}</p>
                  </li>
                ))}
              </ol>
            </aside>

            <div className="min-w-0 space-y-4">
              <div className="rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="rounded bg-surface-2 px-2 py-1 font-semibold text-ink-2">
                    課題{current.taskNo}
                  </span>
                  <span>{TASK_TITLE[current.taskNo]}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-ink-2">
                  {TASK_PROMPT[current.taskNo]}
                </p>
              </div>

              {current.status === 'pending' ? (
                <div className="rounded-lg border border-line bg-surface p-6 text-center">
                  <p className="text-sm text-ink-2">
                    準備ができたら課題を開始してください。開始と同時に 6 分のタイマーが動きます。
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleStartTask()}
                    disabled={busy}
                    className="mt-4 inline-flex items-center gap-2 rounded bg-ink px-5 py-2 text-sm font-semibold text-surface disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    課題を開始
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-line bg-surface">
                  <div className="max-h-[46vh] space-y-4 overflow-y-auto p-4">


                    {lines.length === 0 && !chat.isStreaming && (
                      <p className="text-sm text-muted">
                        質問を入力すると、AI の回答がここに表示されます。
                      </p>
                    )}
                    {lines.map((line) => (
                      <div
                        key={line.id}
                        className={line.role === 'user' ? 'ml-8' : 'mr-2'}
                      >
                        <p className="mb-1 text-[11px] font-semibold text-muted">
                          {line.role === 'user' ? 'あなた' : 'AI'}
                        </p>
                        <div
                          className={
                            line.role === 'user'
                              ? 'rounded bg-surface-2 px-3 py-2 text-sm whitespace-pre-wrap text-ink'
                              : 'text-sm leading-6 text-ink'
                          }
                        >
                          {line.role === 'assistant' ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {line.content}
                            </ReactMarkdown>
                          ) : (
                            line.content
                          )}
                        </div>
                        {line.citations.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {line.citations.map((citation) => (
                              <li key={`${line.id}-${citation.marker}`}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCitation(citation.marker)}
                                  className="w-full rounded border border-line bg-surface-2 px-2 py-1 text-left text-[11px] text-ink-2 hover:border-blue"
                                >
                                  <span className="font-semibold text-blue">
                                    [{citation.marker}]
                                  </span>{' '}
                                  {citation.documentTitle}
                                  {citation.heading ? ` / ${citation.heading}` : ''}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                    {chat.isStreaming && (
                      <div className="mr-2">
                        <p className="mb-1 text-[11px] font-semibold text-muted">AI</p>
                        <div className="text-sm leading-6 text-ink">
                          {chat.content ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {chat.content}
                            </ReactMarkdown>
                          ) : (
                            <span className="flex items-center gap-2 text-muted">
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                              考え中...
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>


                  <div className="border-t border-line bg-surface-2 px-3 py-2">
                    <p className="text-[10px] font-semibold text-muted">
                      質問のヒント（クリックで入力。全条件で同じヒントです）
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {QUESTION_HINTS[current.taskNo].map((hint) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() => setInput(hint)}
                          disabled={
                            chat.isStreaming ||
                            questionCount >= MAX_QUESTIONS
                          }
                          className="rounded border border-line bg-surface px-2 py-1 text-left text-[10px] text-ink-2 hover:border-blue hover:text-blue-ink disabled:cursor-not-allowed disabled:text-faint"
                        >
                          {hint}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[9px] text-muted">
                      AI から質問してくることはありません。まず 1 つ選んで、送ってみてください。
                    </p>
                  </div>

                  <form
                    className="border-t border-line p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      handleAsk();
                    }}
                  >
                    <textarea
                      value={input}
                      onChange={(event) => setInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (
                          event.key === 'Enter' &&
                          (event.metaKey || event.ctrlKey)
                        ) {
                          event.preventDefault();
                          handleAsk();
                        }
                      }}
                      rows={2}
                      placeholder="質問を入力（Ctrl/Cmd + Enter で送信）"
                      className="w-full resize-none rounded border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-xs text-muted">
                        質問 {questionCount} / {MAX_QUESTIONS}
                      </p>
                      <div className="flex items-center gap-2">
                        {chat.isStreaming && (
                          <button
                            type="button"
                            onClick={chat.stop}
                            className="rounded border border-line px-3 py-1.5 text-xs text-ink-2"
                          >
                            停止
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={
                            chat.isStreaming ||
                            questionCount >= MAX_QUESTIONS ||
                            !input.trim()
                          }
                          className="flex items-center gap-1 rounded bg-ink px-3 py-1.5 text-xs font-semibold text-surface disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden />
                          送信
                        </button>
                      </div>
                    </div>
                    {(chat.error || error) && (
                      <p role="alert" className="mt-2 text-xs text-rose">
                        {chat.error?.message ?? error}
                      </p>
                    )}
                    {questionCount >= MAX_QUESTIONS && (
                      <p className="mt-2 text-xs text-amber">
                        質問回数の上限に達しました。課題を完了してください。
                      </p>
                    )}
                  </form>
                </div>
              )}

              {current.status === 'active' && (
                <button
                  type="button"
                  onClick={() => void completeTask('done')}
                  disabled={busy || chat.isStreaming}
                  className="w-full rounded border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink-2 hover:border-ink disabled:opacity-50"
                >
                  この課題を完了する
                </button>
              )}
            </div>

            <aside className="space-y-3">
              <div className="rounded-lg border border-line bg-surface p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  セッション情報
                </p>
                <p className="mt-2 text-lg font-bold">
                  {CONDITION_LABEL[current.condition]}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {CONDITION_DESCRIPTION[current.condition]}
                </p>
                <p className="mt-3 text-xs text-muted">
                  条件はサーバーで固定されています。
                </p>
              </div>
              <div className="rounded-lg border border-line bg-surface p-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-4 w-4 text-blue" aria-hidden />
                  <span className="tabular-nums">{formatClock(remaining)}</span>
                </div>
                <p className="mt-1 text-xs text-muted">残り時間（6分）</p>
                {remaining <= 300 && current.status === 'active' && (
                  <p
                    className="mt-2 text-xs font-semibold text-amber"
                    aria-live="polite"
                  >
                    残り5分を切りました。
                  </p>
                )}
              </div>
              <details className="rounded-lg border border-line bg-surface p-3 text-xs text-ink-2">
                <summary className="cursor-pointer font-semibold">ヘルプ</summary>
                <p className="mt-2 leading-5 text-muted">
                  質問は10回までです。時間切れになると自動保存され、次の課題に進みます。
                  会話本文はイベントに保存されません。
                </p>
              </details>
            </aside>
          </div>
        </section>
      )}


      {step === 'sus' && detail && (
        <section className="mx-auto max-w-3xl px-4 py-10">
          <h1 className="text-xl font-bold">システムの使いやすさについて</h1>
          <p className="mt-2 text-sm text-ink-2">
            10 問すべてに、1（全くそう思わない）〜5（非常にそう思う）で回答してください。
          </p>
          <div className="mt-6 space-y-3">
            {SUS_QUESTIONS.map((question, index) => (
              <fieldset
                key={question}
                className="rounded-lg border border-line bg-surface p-4"
              >
                <legend className="px-1 text-sm font-semibold">
                  {index + 1}. {question}
                </legend>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label
                      key={value}
                      className={`cursor-pointer rounded border px-3 py-1.5 text-sm ${
                        susAnswers[index] === value
                          ? 'border-blue bg-violet-soft text-blue-ink'
                          : 'border-line bg-surface-2 text-ink-2'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`sus-${index}`}
                        value={value}
                        checked={susAnswers[index] === value}
                        onChange={() =>
                          setSusAnswers((previous) =>
                            previous.map((answer, answerIndex) =>
                              answerIndex === index ? value : answer,
                            ),
                          )
                        }
                        className="sr-only"
                      />
                      {value}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-rose">{error}</p>}
          <button
            type="button"
            onClick={() => void handleSus()}
            disabled={busy || susAnswers.some((answer) => answer === 0)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded bg-ink px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            回答を送信して実験を終了
          </button>
        </section>
      )}

      {step === 'done' && (
        <section className="mx-auto max-w-xl px-4 py-16">
          <div className="rounded-lg border border-line bg-surface p-6 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-teal" aria-hidden />
            <h1 className="mt-3 text-xl font-bold">実験は終了しました</h1>
            <p className="mt-2 text-sm leading-6 text-ink-2">
              ご協力ありがとうございました。実験者に声をかけてください。
            </p>
            {susScore !== null && (
              <p className="mt-4 text-sm text-ink">
                SUS スコア: <strong>{susScore}</strong> / 100
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-rose">
                {error}
              </p>
            )}
            <div className="mt-6 space-y-2">
              {detail && (
                <button
                  type="button"
                  onClick={() => void handlePurge()}
                  className="flex w-full items-center justify-center gap-2 rounded border border-line px-4 py-2 text-sm text-ink-2 hover:border-rose hover:text-rose"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  会話履歴を削除する（任意）
                </button>
              )}
              {purged > 0 && (
                <p className="text-xs text-muted">{purged} 件の会話を削除しました。</p>
              )}
              <button
                type="button"
                onClick={() => {
                  window.sessionStorage.removeItem(CODE_STORAGE_KEY);
                  if (detail) {
                    window.sessionStorage.removeItem(
                      consentStorageKey(detail.participant.code),
                    );
                  }
                  window.sessionStorage.removeItem(CONSENT_STORAGE_KEY);
                  setDetail(null);
                  setCurrent(null);
                  setConversationId(null);
                  setCode('');
                  setLines([]);
                  setSusAnswers(Array.from({ length: 10 }, () => 0));
                  setSusScore(null);
                  setError(null);
                  setPurged(0);
                  setStep('code');
                }}
                className="w-full rounded bg-ink px-4 py-2 text-sm font-semibold text-surface"
              >
                最初の画面へ
              </button>
            </div>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={abortOpen}
        title="実験を中断しますか？"
        description="中断しても不利益はありません。ここまでの記録は保存されます。"
        confirmLabel="中断する"
        onConfirm={() => void handleAbort()}
        onCancel={() => setAbortOpen(false)}
      />
    </main>
  );
}

