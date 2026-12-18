'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  FileText,
  FolderOpen,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FileOperationApprovalDialog } from '@/components/workspace/FileOperationApprovalDialog';
import type {
  ProjectFileOperation,
  ProjectFileRecord,
} from '@/lib/workspace/file-types';

const EXPERTS = [
  { id: 'pm', label: 'PM AI' },
  { id: 'se', label: 'SE AI' },
  { id: 'uiux', label: 'UI/UX AI' },
  { id: 'db', label: 'DB AI' },
  { id: 'qa', label: 'QA AI' },
] as const;

function readError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

function formatSize(text: string): string {
  if (text.length < 1000) return `${text.length}文字`;
  return `${(text.length / 1000).toFixed(1)}k文字`;
}

export function ProjectFilesWorkspace({
  projectId,
  projectName,
  initialFiles,
  initialAlwaysAllow,
}: {
  projectId: string;
  projectName: string;
  initialFiles: ProjectFileRecord[];
  initialAlwaysAllow: boolean;
}) {
  const [files, setFiles] = useState(initialFiles);
  const [selectedPath, setSelectedPath] = useState(
    initialFiles[0]?.path ?? null,
  );
  const [alwaysAllow, setAlwaysAllow] = useState(initialAlwaysAllow);
  const [expertKey, setExpertKey] = useState<(typeof EXPERTS)[number]['id']>('pm');
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{
    summary: string;
    operations: ProjectFileOperation[];
  } | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  const activeFile =
    files.find((file) => file.path === selectedPath) ?? files[0] ?? null;

  const requestChanges = async () => {
    if (busy || !instruction.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/workspace/files/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          expertKey,
          instruction: instruction.trim(),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? 'AIにファイル操作を依頼できませんでした');
        return;
      }
      if (typeof payload !== 'object' || payload === null) {
        setError('AIにファイル操作を依頼できませんでした');
        return;
      }
      const data = payload as {
        summary?: unknown;
        operations?: unknown;
        applied?: unknown;
        files?: unknown;
        alwaysAllow?: unknown;
      };
      if (Array.isArray(data.files)) {
        setFiles(data.files as ProjectFileRecord[]);
      }
      if (typeof data.alwaysAllow === 'boolean') {
        setAlwaysAllow(data.alwaysAllow);
      }
      const operations = Array.isArray(data.operations)
        ? (data.operations as ProjectFileOperation[])
        : [];
      const summary =
        typeof data.summary === 'string' ? data.summary : '';
      if (operations.length === 0) {
        setNotice(summary || '変更は不要でした。');
        return;
      }
      if (data.applied === true) {
        setNotice('常に許可の設定により、ファイル変更を反映しました。');
        return;
      }
      setProposal({ summary, operations });
      setApprovalError(null);
    } catch {
      setError('AIにファイル操作を依頼できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const approve = async (remember: boolean) => {
    if (!proposal || approvalBusy) return;
    setApprovalBusy(true);
    setApprovalError(null);
    try {
      const response = await fetch('/api/workspace/files/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          operations: proposal.operations,
          remember,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setApprovalError(readError(payload) ?? 'ファイル操作を適用できませんでした');
        return;
      }
      if (typeof payload === 'object' && payload !== null) {
        const data = payload as {
          files?: unknown;
          alwaysAllow?: unknown;
        };
        if (Array.isArray(data.files)) {
          setFiles(data.files as ProjectFileRecord[]);
        }
        if (typeof data.alwaysAllow === 'boolean') {
          setAlwaysAllow(data.alwaysAllow);
        }
      }
      setProposal(null);
      setInstruction('');
      setNotice(
        remember
          ? 'ファイル変更を適用し、このプロジェクトのAIファイル操作を常に許可しました。'
          : 'ファイル変更を適用しました。',
      );
    } catch {
      setApprovalError('ファイル操作を適用できませんでした');
    } finally {
      setApprovalBusy(false);
    }
  };

  const revokeAlwaysAllow = async () => {
    if (permissionBusy) return;
    setPermissionBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/files/permissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, allowed: false }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload) ?? '常時許可を解除できませんでした');
        return;
      }
      if (
        typeof payload === 'object' &&
        payload !== null &&
        typeof (payload as { alwaysAllow?: unknown }).alwaysAllow === 'boolean'
      ) {
        setAlwaysAllow((payload as { alwaysAllow: boolean }).alwaysAllow);
      }
      setNotice('AIファイル操作の常時許可を解除しました。');
    } catch {
      setError('常時許可を解除できませんでした');
    } finally {
      setPermissionBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <Link
        href={`/projects/${encodeURIComponent(projectId)}`}
        className="inline-flex items-center gap-1 text-[10px] font-medium text-muted hover:text-ink-2"
      >
        <ArrowLeft size={12} aria-hidden="true" />
        開発室へ戻る
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-ink">AIファイル</h2>
          <p className="mt-0.5 text-[10px] text-muted">
            {projectName} のファイルをAIが操作できます。変更は許可後に反映されます。
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-chip bg-blue-soft px-2 py-1 text-[9px] font-medium text-blue-ink">
          <FolderOpen size={12} aria-hidden="true" />
          プロジェクト内ファイル
        </span>
      </div>

      {alwaysAllow ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-panel border border-amber/30 bg-amber-soft px-3 py-2 text-[10px] text-amber">
          <ShieldCheck size={13} aria-hidden="true" />
          <span className="font-semibold">
            このプロジェクトのAIファイル操作を常に許可しています
          </span>
          <span>次回から確認なしで反映されます。</span>
          <button
            type="button"
            onClick={() => void revokeAlwaysAllow()}
            disabled={permissionBusy}
            className="ml-auto inline-flex items-center gap-1 rounded-button border border-amber/30 bg-surface px-2 py-1 font-medium disabled:cursor-not-allowed disabled:opacity-60"
          >
            {permissionBusy ? (
              <Loader2 size={11} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={11} aria-hidden="true" />
            )}
            解除
          </button>
        </div>
      ) : (
        <p className="mt-4 rounded-panel border border-line bg-surface px-3 py-2 text-[10px] leading-[1.7] text-muted">
          AIはファイルを読み取って変更案を作り、承認後にだけ反映します。削除も承認が必要です。
        </p>
      )}

      <section className="mt-4 rounded-card border border-line bg-surface p-3.5 shadow-card">
        <h3 className="text-[12px] font-bold text-ink">AIにファイル変更を依頼</h3>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <label className="shrink-0 text-[10px] font-semibold text-ink-2">
            担当AI
            <select
              value={expertKey}
              onChange={(event) =>
                setExpertKey(event.target.value as (typeof EXPERTS)[number]['id'])
              }
              disabled={busy}
              className="mt-1 block w-full rounded-button border border-line bg-surface-2 px-2.5 py-2 text-[11px] text-ink outline-none focus:border-blue sm:w-36"
            >
              {EXPERTS.map((expert) => (
                <option key={expert.id} value={expert.id}>
                  {expert.label}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 flex-1 text-[10px] font-semibold text-ink-2">
            依頼内容
            <textarea
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              rows={2}
              maxLength={2000}
              disabled={busy}
              placeholder="例: README.mdを作り、このプロジェクトの目的と使い方を書いて"
              className="mt-1 block w-full resize-none rounded-button border border-line bg-surface-2 px-3 py-2 text-[11px] leading-[1.7] text-ink outline-none placeholder:text-faint focus:border-blue focus:ring-2 focus:ring-blue/15 disabled:cursor-not-allowed disabled:text-faint"
            />
          </label>
          <button
            type="button"
            onClick={() => void requestChanges()}
            disabled={busy || !instruction.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-button bg-blue px-3 py-2 text-[11px] font-semibold text-surface hover:bg-blue-ink disabled:cursor-not-allowed disabled:bg-line-2 disabled:text-faint"
          >
            {busy ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={13} aria-hidden="true" />
            )}
            {busy ? '作成中…' : 'AIに変更を依頼'}
          </button>
        </div>
        <p className="mt-2 text-[9px] leading-[1.7] text-muted">
          AIはプロジェクト内のファイル一覧と内容を読み取り、変更案を作ります。1回の操作は最大5件です。
        </p>
      </section>

      {error ? (
        <p role="alert" className="mt-3 rounded-panel bg-rose-soft px-3 py-2 text-[11px] text-rose">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 rounded-panel bg-teal-soft px-3 py-2 text-[11px] text-teal">
          {notice}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <section className="rounded-card border border-line bg-surface p-3 shadow-card">
          <h3 className="text-[11px] font-bold text-ink">
            ファイル
            <span className="ml-1 font-mono text-[9px] font-normal text-muted">
              {files.length} / 100
            </span>
          </h3>
          {files.length === 0 ? (
            <p className="mt-2 text-[10px] leading-[1.8] text-muted">
              ファイルはまだありません。上の依頼からAIに作成を頼めます。
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {files.map((file) => {
                const selected = activeFile?.path === file.path;
                return (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`flex w-full items-start gap-1.5 rounded-button px-2 py-1.5 text-left ${
                        selected ? 'bg-blue-soft' : 'hover:bg-surface-2'
                      }`}
                    >
                      <FileText
                        size={13}
                        className={selected ? 'mt-0.5 text-blue' : 'mt-0.5 text-muted'}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span
                          className={`block break-all font-mono text-[10px] ${
                            selected ? 'text-blue-ink' : 'text-ink-2'
                          }`}
                        >
                          {file.path}
                        </span>
                        <span className="mt-0.5 block text-[8px] text-muted">
                          {formatSize(file.content)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-card border border-line bg-surface p-3 shadow-card">
          {activeFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <h3 className="break-all font-mono text-[11px] font-semibold text-ink">
                  {activeFile.path}
                </h3>
                <span className="text-[9px] text-muted">
                  {formatSize(activeFile.content)}
                </span>
              </div>
              <pre className="mt-2 max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-panel bg-surface-2 p-3 font-mono text-[10.5px] leading-[1.8] text-ink">
                {activeFile.content || '（空のファイル）'}
              </pre>
            </>
          ) : (
            <p className="text-[11px] text-muted">
              ファイルを選ぶと内容を表示します。
            </p>
          )}
        </section>
      </div>

      {proposal ? (
        <FileOperationApprovalDialog
          operations={proposal.operations}
          summary={proposal.summary}
          busy={approvalBusy}
          error={approvalError}
          onCancel={() => {
            if (!approvalBusy) setProposal(null);
          }}
          onApprove={(remember) => void approve(remember)}
        />
      ) : null}
    </div>
  );
}
