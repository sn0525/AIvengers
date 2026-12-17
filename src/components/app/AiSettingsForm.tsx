'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/workspace/ConfirmDialog';

type AiProviderId = 'deepseek' | 'gemini' | 'openai_compatible';

type AiProviderStatus = {
  id: AiProviderId;
  label: string;
  description: string;
  configured: boolean;
  source: 'db' | 'env' | 'none';
  maskedKey: string | null;
  defaultModel: string;
  models: string[];
};

type AiStatus = {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  maskedKey: string | null;
  model: string;
  provider: AiProviderId;
  providerLabel: string;
  providers: AiProviderStatus[];
};

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

const SOURCE_LABEL: Record<AiStatus['source'], string> = {
  db: 'このアプリの設定',
  env: '.env.local の環境変数',
  none: '未設定',
};

export function AiSettingsForm() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId | null>(
    null,
  );
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch('/api/settings/ai', { cache: 'no-store' });
        const payload: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setError(readError(payload) ?? '設定を読み込めませんでした');
          return;
        }
        const next = payload as AiStatus;
        setStatus(next);
        setSelectedProvider(next.provider);
        setModel(next.model);
      } catch {
        if (!cancelled) setError('設定を読み込めませんでした');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProviderStatus =
    status?.providers.find((provider) => provider.id === selectedProvider) ??
    null;
  const selectionChanged = Boolean(
    status &&
      selectedProvider !== status.provider &&
      selectedProvider !== null,
  ) || Boolean(status && model.trim() !== status.model);
  const hasNewKey = Boolean(apiKey.trim());
  const canSave =
    Boolean(status && selectedProvider && model.trim()) &&
    !busy &&
    (hasNewKey || (selectionChanged && Boolean(selectedProviderStatus?.configured)));

  const changeProvider = (nextId: AiProviderId) => {
    setSelectedProvider(nextId);
    setApiKey('');
    setError(null);
    setNotice(null);
    const nextStatus = status?.providers.find((provider) => provider.id === nextId);
    setModel(
      nextId === status?.provider
        ? (status?.model ?? '')
        : (nextStatus?.defaultModel ?? ''),
    );
  };

  const save = async () => {
    if (!status || !selectedProvider || !canSave) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const trimmedKey = apiKey.trim();
    const providerChanged = selectedProvider !== status.provider;
    try {
      const response = await fetch('/api/settings/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          model: model.trim(),
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? 'AI の設定を保存できませんでした');
        return;
      }
      const next = payload as AiStatus;
      setStatus(next);
      setSelectedProvider(next.provider);
      setModel(next.model);
      setApiKey('');
      setShowKey(false);
      setNotice(
        trimmedKey
          ? 'API キーを保存し、AI の設定を更新しました。'
          : providerChanged
            ? '使用するAIを切り替えました。'
            : 'モデルを変更しました。',
      );
    } catch {
      setError('AI の設定を保存できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (clearing || !selectedProvider) return;
    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/settings/ai?provider=${encodeURIComponent(selectedProvider)}`,
        { method: 'DELETE' },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? 'API キーを削除できませんでした');
        return;
      }
      const next = payload as AiStatus;
      setStatus(next);
      setClearOpen(false);
      setApiKey('');
      setShowKey(false);
      setNotice('保存した API キーを削除しました。');
    } catch {
      setError('API キーを削除できませんでした');
    } finally {
      setClearing(false);
    }
  };

  const modelOptions = selectedProviderStatus?.models ?? [];
  const suggestions =
    model.trim() && !modelOptions.includes(model.trim())
      ? [model.trim(), ...modelOptions]
      : modelOptions;

  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10 sm:px-8">
      <Link href="/" className="text-[11px] font-medium text-muted hover:text-ink-2">
        ← プロジェクト一覧へ戻る
      </Link>

      <div className="mt-5 rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-button bg-blue-soft text-blue">
            <KeyRound size={17} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[18px] font-bold tracking-tight text-ink">
              AI 接続設定
            </h1>
            <p className="text-[10px] text-muted">使用するAIとAPIキー</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 rounded-chip bg-teal-soft px-2 py-0.5 text-[9px] font-medium text-teal">
            <ShieldCheck size={11} aria-hidden="true" />
            ローカル限定
          </span>
        </div>

        <div className="mt-5 rounded-panel border border-line bg-surface-2 p-3.5">
          <p className="text-[9px] font-semibold tracking-[0.12em] text-muted">
            現在の設定
          </p>
          {loading ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              読み込み中…
            </p>
          ) : status ? (
            <dl className="mt-2 space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">接続</dt>
                <dd className={status.configured ? 'font-semibold text-teal' : 'font-semibold text-rose'}>
                  {status.configured ? '設定済み' : '未設定'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">使用するAI</dt>
                <dd className="font-semibold text-ink-2">{status.providerLabel}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">モデル</dt>
                <dd className="font-mono text-ink-2">{status.model}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">キー</dt>
                <dd className="font-mono text-ink-2">{status.maskedKey ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">取得元</dt>
                <dd className="text-ink-2">{SOURCE_LABEL[status.source]}</dd>
              </div>
            </dl>
          ) : null}
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold text-ink-2">
              使用するAI
              <select
                value={selectedProvider ?? ''}
                onChange={(event) => {
                  const nextId = event.target.value as AiProviderId;
                  changeProvider(nextId);
                }}
                disabled={!status || busy}
                className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15 disabled:cursor-not-allowed disabled:text-faint"
              >
                {(status?.providers ?? []).map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-semibold text-ink-2">
              モデル
              <input
                type="text"
                list="ai-model-options"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                disabled={!status || busy}
                spellCheck={false}
                placeholder={selectedProviderStatus?.defaultModel ?? 'モデル名'}
                className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15 disabled:cursor-not-allowed disabled:text-faint"
              />
              <datalist id="ai-model-options">
                {suggestions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="rounded-panel border border-line bg-surface px-3 py-2 text-[10px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">このAIのAPIキー</span>
              <span
                className={
                  selectedProviderStatus?.configured
                    ? 'font-medium text-teal'
                    : 'font-medium text-rose'
                }
              >
                {selectedProviderStatus?.configured
                  ? `設定済み ${selectedProviderStatus.maskedKey ?? ''}`
                  : '未設定'}
              </span>
            </div>
            {selectedProviderStatus?.source === 'env' ? (
              <p className="mt-1.5 leading-[1.7] text-amber">
                .env.local のキーを使用しています。ここで保存すると、アプリ内のキーが優先されます。
              </p>
            ) : null}
          </div>

          <label className="block text-[11px] font-semibold text-ink-2">
            API キー
            <div className="mt-1.5 flex items-center rounded-button border border-line bg-surface-2 focus-within:border-blue focus-within:ring-2 focus-within:ring-blue/15">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                placeholder="APIキー（変更する場合のみ入力）"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[12px] text-ink outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? 'API キーを隠す' : 'API キーを表示'}
                className="px-2.5 text-muted hover:text-ink-2"
              >
                {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          {selectedProviderStatus &&
          !selectedProviderStatus.configured &&
          !hasNewKey ? (
            <p className="rounded-panel bg-amber-soft px-3 py-2 text-[10px] leading-[1.7] text-amber">
              {selectedProviderStatus.label} はAPIキーが未設定です。APIキーを入力してください。
            </p>
          ) : null}

          {status && selectedProvider && selectedProvider !== status.provider ? (
            <p className="rounded-panel bg-amber-soft px-3 py-2 text-[10px] leading-[1.7] text-amber">
              保存すると、使用するAIを「{selectedProviderStatus?.label}」に切り替えます。
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="rounded-panel bg-teal-soft px-3 py-2 text-[11px] text-teal">
              {notice}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={!canSave || busy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-button bg-blue px-3 py-2.5 text-[11px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
          >
            {busy ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound size={13} aria-hidden="true" />
            )}
            {busy ? '接続テスト中…' : '保存して接続テスト'}
          </button>
        </form>

        <p className="mt-3 text-[9.5px] leading-[1.8] text-muted">
          キーはAIごとに暗号化してサーバー側に保存されます。ブラウザの localStorage には保存しません。
          この画面はアプリを起動した PC（localhost）からのみ操作できます。
        </p>

        {selectedProviderStatus?.source === 'db' ? (
          <button
            type="button"
            onClick={() => setClearOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-medium text-rose hover:underline"
          >
            <Trash2 size={12} aria-hidden="true" />
            保存したキーを削除
          </button>
        ) : null}
      </div>

      <ConfirmDialog
        open={clearOpen}
        title="保存した API キーを削除しますか？"
        description="削除すると .env.local のキーがある場合はそちらに戻ります。"
        confirmLabel="削除する"
        busy={clearing}
        onConfirm={() => void clear()}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
}
