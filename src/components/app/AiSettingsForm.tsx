'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Cpu,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/workspace/ConfirmDialog';
import type { AiProviderId } from '@/lib/ai/providers';
import { cn } from '@/lib/utils/cn';

type AiKeySource = 'db' | 'env' | 'none';

type ProviderStatusEntry = {
  id: AiProviderId;
  name: string;
  description: string;
  protocol: 'openai_compatible' | 'anthropic';
  requiresApiKey: boolean;
  keyPlaceholder: string;
  suggestedModels: string[];
  defaultBaseUrl: string;
  defaultModel: string;
  configured: boolean;
  source: AiKeySource;
  hasStoredKey: boolean;
  hasStoredConfig: boolean;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
};

type AiSettingsStatus = {
  activeProvider: AiProviderId;
  activeProviderName: string;
  configured: boolean;
  source: AiKeySource;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
  hasDbSettings: boolean;
  providers: ProviderStatusEntry[];
};

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

const SOURCE_LABEL: Record<AiKeySource, string> = {
  db: 'このアプリの設定',
  env: '.env.local の環境変数',
  none: '未設定',
};

export function AiSettingsForm() {
  const [status, setStatus] = useState<AiSettingsStatus | null>(null);
  const [selectedProvider, setSelectedProvider] =
    useState<AiProviderId>('deepseek');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyMode, setBusyMode] = useState<'save' | 'test' | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearTarget, setClearTarget] = useState<'provider' | 'all' | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const applySelectedProvider = useCallback(
    (nextStatus: AiSettingsStatus, providerId: AiProviderId) => {
      const entry =
        nextStatus.providers.find((item) => item.id === providerId) ??
        nextStatus.providers[0];
      if (!entry) return;
      setSelectedProvider(entry.id);
      setBaseUrl(entry.baseUrl || entry.defaultBaseUrl);
      setModel(entry.model || entry.defaultModel);
      setApiKey('');
      setShowKey(false);
    },
    [],
  );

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
        const nextStatus = payload as AiSettingsStatus;
        setStatus(nextStatus);
        applySelectedProvider(nextStatus, nextStatus.activeProvider);
      } catch {
        if (!cancelled) setError('設定を読み込めませんでした');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applySelectedProvider]);

  const selectedEntry =
    status?.providers.find((item) => item.id === selectedProvider) ?? null;

  const handleSelectProvider = (providerId: AiProviderId) => {
    if (!status || busyMode) return;
    setError(null);
    setNotice(null);
    applySelectedProvider(status, providerId);
  };

  const canSubmit = (() => {
    if (!selectedEntry || busyMode) return false;
    if (!baseUrl.trim() || !model.trim()) return false;
    if (!selectedEntry.requiresApiKey) return true;
    return Boolean(
      apiKey.trim() ||
        selectedEntry.hasStoredKey ||
        selectedEntry.source === 'env',
    );
  })();

  const submitSettings = async (testOnly: boolean) => {
    if (!canSubmit || !selectedEntry) return;
    setBusyMode(testOnly ? 'test' : 'save');
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/settings/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedEntry.id,
          apiKey: apiKey.trim() || undefined,
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          testOnly,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(
          readError(payload) ??
            (testOnly
              ? '接続テストに失敗しました'
              : 'AI 接続設定を保存できませんでした'),
        );
        return;
      }

      if (testOnly) {
        const result = payload as { message?: string };
        setNotice(
          `${selectedEntry.name}: ${result.message ?? '接続できました'}`,
        );
        return;
      }

      const nextStatus = payload as AiSettingsStatus;
      setStatus(nextStatus);
      applySelectedProvider(nextStatus, nextStatus.activeProvider);
      setNotice(
        `${nextStatus.activeProviderName}（${nextStatus.model}）を有効にしました。`,
      );
    } catch {
      setError(
        testOnly
          ? '接続テストに失敗しました'
          : 'AI 接続設定を保存できませんでした',
      );
    } finally {
      setBusyMode(null);
    }
  };

  const clearSettings = async () => {
    if (clearing || !clearTarget) return;
    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      const url =
        clearTarget === 'provider' && selectedEntry
          ? `/api/settings/ai?provider=${encodeURIComponent(selectedEntry.id)}`
          : '/api/settings/ai';
      const response = await fetch(url, { method: 'DELETE' });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? '設定を削除できませんでした');
        return;
      }
      const nextStatus = payload as AiSettingsStatus;
      setStatus(nextStatus);
      applySelectedProvider(
        nextStatus,
        clearTarget === 'provider'
          ? selectedProvider
          : nextStatus.activeProvider,
      );
      setClearTarget(null);
      setNotice(
        clearTarget === 'provider'
          ? '選択中プロバイダの保存設定を削除しました。'
          : '保存した AI 設定をすべてリセットしました。',
      );
    } catch {
      setError('設定を削除できませんでした');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
      <Link
        href="/"
        className="text-[11px] font-medium text-muted hover:text-ink-2"
      >
        ← プロジェクト一覧へ戻る
      </Link>

      <div className="mt-4 rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-button bg-blue-soft text-blue">
            <KeyRound size={17} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-ink">
              AI 接続設定
            </h1>
            <p className="text-[10px] text-muted">
              使用する AI プロバイダ・モデル・API キーを切り替え
            </p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 rounded-chip bg-teal-soft px-2 py-0.5 text-[9px] font-medium text-teal">
            <ShieldCheck size={11} aria-hidden="true" />
            ローカル限定
          </span>
        </div>

        <div className="mt-5 rounded-panel border border-line bg-surface-2 p-3.5">
          <p className="text-[9px] font-semibold tracking-[0.12em] text-muted">
            現在アクティブな AI
          </p>
          {loading ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              読み込み中…
            </p>
          ) : status ? (
            <dl className="mt-2 grid gap-1.5 text-[11px] sm:grid-cols-2">
              <div className="flex justify-between gap-3 sm:justify-start">
                <dt className="text-muted">プロバイダ</dt>
                <dd className="font-semibold text-ink">
                  {status.activeProviderName}
                </dd>
              </div>
              <div className="flex justify-between gap-3 sm:justify-start">
                <dt className="text-muted">接続</dt>
                <dd
                  className={
                    status.configured
                      ? 'font-semibold text-teal'
                      : 'font-semibold text-rose'
                  }
                >
                  {status.configured ? '設定済み' : '未設定'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 sm:justify-start">
                <dt className="text-muted">モデル</dt>
                <dd className="truncate font-mono text-ink-2">
                  {status.model || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 sm:justify-start">
                <dt className="text-muted">取得元</dt>
                <dd className="text-ink-2">{SOURCE_LABEL[status.source]}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:col-span-2 sm:justify-start">
                <dt className="text-muted">キー</dt>
                <dd className="font-mono text-ink-2">
                  {status.maskedKey ?? '—'}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>

        {status ? (
          <>
            <div className="mt-6">
              <p className="text-[11px] font-semibold text-ink-2">
                1. AI プロバイダを選択
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {status.providers.map((provider) => {
                  const isSelected = provider.id === selectedProvider;
                  const isActive = provider.id === status.activeProvider;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      disabled={Boolean(busyMode)}
                      onClick={() => handleSelectProvider(provider.id)}
                      className={cn(
                        'flex flex-col items-start rounded-panel border px-3 py-2.5 text-left transition-colors',
                        isSelected
                          ? 'border-blue bg-blue-soft/40 ring-2 ring-blue/15'
                          : 'border-line bg-surface hover:bg-surface-2',
                      )}
                    >
                      <div className="flex w-full items-center gap-1.5">
                        <Cpu
                          size={13}
                          className={isSelected ? 'text-blue' : 'text-muted'}
                          aria-hidden="true"
                        />
                        <span className="text-[12px] font-bold text-ink">
                          {provider.name}
                        </span>
                        <span className="ml-auto flex items-center gap-1">
                          {isActive ? (
                            <span className="inline-flex items-center gap-0.5 rounded-chip bg-blue px-1.5 py-0.5 text-[9px] font-semibold text-surface">
                              <Check size={9} aria-hidden="true" />
                              使用中
                            </span>
                          ) : provider.configured ? (
                            <span className="rounded-chip bg-teal-soft px-1.5 py-0.5 text-[9px] font-medium text-teal">
                              設定済み
                            </span>
                          ) : (
                            <span className="rounded-chip bg-surface-2 px-1.5 py-0.5 text-[9px] text-muted">
                              未設定
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] leading-[1.5] text-muted">
                        {provider.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedEntry ? (
              <form
                className="mt-6 space-y-4 border-t border-line pt-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitSettings(false);
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-ink-2">
                    2. {selectedEntry.name} の接続設定
                  </p>
                  <span className="font-mono text-[9px] text-muted">
                    {selectedEntry.protocol === 'anthropic'
                      ? 'Anthropic Messages API'
                      : 'OpenAI 互換 API'}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ink-2">
                    モデル名
                    <input
                      type="text"
                      value={model}
                      onChange={(event) => setModel(event.target.value)}
                      spellCheck={false}
                      placeholder={
                        selectedEntry.defaultModel || '例: meta-llama/...'
                      }
                      className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
                    />
                  </label>
                  {selectedEntry.suggestedModels.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[9.5px] text-muted">候補:</span>
                      {selectedEntry.suggestedModels.map((candidate) => (
                        <button
                          key={candidate}
                          type="button"
                          onClick={() => setModel(candidate)}
                          className={cn(
                            'rounded-chip border px-2 py-0.5 font-mono text-[10px] transition-colors',
                            model.trim() === candidate
                              ? 'border-blue bg-blue-soft text-blue-ink'
                              : 'border-line bg-surface-2 text-ink-2 hover:bg-surface',
                          )}
                        >
                          {candidate}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="ai-base-url"
                      className="text-[11px] font-semibold text-ink-2"
                    >
                      Base URL
                    </label>
                    {selectedEntry.defaultBaseUrl &&
                    baseUrl.trim() !== selectedEntry.defaultBaseUrl ? (
                      <button
                        type="button"
                        onClick={() => setBaseUrl(selectedEntry.defaultBaseUrl)}
                        className="inline-flex items-center gap-1 text-[9.5px] text-blue hover:underline"
                      >
                        <RotateCcw size={10} aria-hidden="true" />
                        初期値に戻す
                      </button>
                    ) : null}
                  </div>
                  <input
                    id="ai-base-url"
                    type="url"
                    value={baseUrl}
                    onChange={(event) => setBaseUrl(event.target.value)}
                    spellCheck={false}
                    placeholder={
                      selectedEntry.defaultBaseUrl ||
                      'https://api.example.com/v1'
                    }
                    className="mt-1.5 w-full rounded-button border border-line bg-surface-2 px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-blue focus:ring-2 focus:ring-blue/15"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ink-2">
                    API キー
                    {!selectedEntry.requiresApiKey ? (
                      <span className="ml-1.5 font-normal text-muted">
                        （ローカル実行時は任意）
                      </span>
                    ) : null}
                    <div className="mt-1.5 flex items-center rounded-button border border-line bg-surface-2 focus-within:border-blue focus-within:ring-2 focus-within:ring-blue/15">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(event) => setApiKey(event.target.value)}
                        autoComplete="new-password"
                        spellCheck={false}
                        placeholder={
                          selectedEntry.maskedKey
                            ? `設定済み（${selectedEntry.maskedKey}）を維持 / 変更時のみ入力`
                            : selectedEntry.keyPlaceholder
                        }
                        className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[12px] text-ink outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((value) => !value)}
                        aria-label={
                          showKey ? 'API キーを隠す' : 'API キーを表示'
                        }
                        className="px-2.5 text-muted hover:text-ink-2"
                      >
                        {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </label>
                  {selectedEntry.maskedKey ? (
                    <p className="mt-1 text-[9.5px] text-muted">
                      空欄のまま保存すると、{SOURCE_LABEL[selectedEntry.source]}
                      のキー（<span className="font-mono">{selectedEntry.maskedKey}</span>）を引き継ぎます。
                    </p>
                  ) : null}
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose"
                  >
                    {error}
                  </p>
                ) : null}
                {notice ? (
                  <p
                    role="status"
                    className="rounded-panel bg-teal-soft px-3 py-2 text-[11px] text-teal"
                  >
                    {notice}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-button bg-blue px-4 py-2.5 text-[11px] font-medium text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
                  >
                    {busyMode === 'save' ? (
                      <Loader2
                        size={13}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <KeyRound size={13} aria-hidden="true" />
                    )}
                    {busyMode === 'save'
                      ? '接続テストして保存中…'
                      : '保存してこの AI に切り替え'}
                  </button>

                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => void submitSettings(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-button border border-line bg-surface-2 px-3.5 py-2.5 text-[11px] font-medium text-ink-2 hover:bg-surface disabled:cursor-not-allowed disabled:text-faint"
                  >
                    {busyMode === 'test' ? (
                      <Loader2
                        size={13}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <FlaskConical size={13} aria-hidden="true" />
                    )}
                    接続テストのみ
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  {selectedEntry.hasStoredConfig ? (
                    <button
                      type="button"
                      onClick={() => setClearTarget('provider')}
                      className="inline-flex items-center gap-1.5 text-[10px] font-medium text-rose hover:underline"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      {selectedEntry.name} の保存設定を削除
                    </button>
                  ) : null}

                  {status.hasDbSettings ? (
                    <button
                      type="button"
                      onClick={() => setClearTarget('all')}
                      className="inline-flex items-center gap-1.5 text-[10px] font-medium text-muted hover:text-rose hover:underline"
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      すべての保存設定をリセット
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}
          </>
        ) : null}

        <p className="mt-4 text-[9.5px] leading-[1.8] text-muted">
          API キーは暗号化してサーバー側（PostgreSQL）に保存されます。ブラウザの
          localStorage には保存しません。この画面はアプリを起動した
          PC（localhost）からのみ操作できます。
        </p>
      </div>

      <ConfirmDialog
        open={clearTarget !== null}
        title={
          clearTarget === 'provider'
            ? `${selectedEntry?.name ?? ''} の保存設定を削除しますか？`
            : '保存した AI 設定をすべてリセットしますか？'
        }
        description={
          clearTarget === 'provider'
            ? '削除すると、.env.local に対応する設定がある場合はそちらに戻ります。'
            : 'アプリ内で保存したすべてのプロバイダ設定を削除し、.env.local の設定に戻ります。'
        }
        confirmLabel="削除する"
        busy={clearing}
        onConfirm={() => void clearSettings()}
        onCancel={() => setClearTarget(null)}
      />
    </div>
  );
}
