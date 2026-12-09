'use client';

import type {
  ExperimentEventPayload,
  ExperimentEventType,
} from './experiment-events';

export const EXPERIMENT_QUEUE_KEY = 'aiv_events_v1';
const MAX_QUEUE = 500;
const FLUSH_INTERVAL_MS = 30_000;

type QueuedEvent = {
  sessionId: string;
  eventUid: string;
  type: ExperimentEventType;
  step: string;
  payload: ExperimentEventPayload;
  occurredAt: string;
  clientTs: string;
};

let flushing = false;

function readQueue(): QueuedEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EXPERIMENT_QUEUE_KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is QueuedEvent => {
      if (typeof item !== 'object' || item === null) return false;
      const record = item as Record<string, unknown>;
      return (
        typeof record.sessionId === 'string' &&
        typeof record.eventUid === 'string' &&
        typeof record.type === 'string' &&
        typeof record.step === 'string' &&
        typeof record.payload === 'object' &&
        record.payload !== null &&
        typeof record.occurredAt === 'string' &&
        typeof record.clientTs === 'string'
      );
    });
  } catch {
    return [];
  }
}

function writeQueue(events: QueuedEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      EXPERIMENT_QUEUE_KEY,
      JSON.stringify(events.slice(-MAX_QUEUE)),
    );
  } catch {
    // localStorage が使えない場合も操作は止めない
  }
}

export function recordExperimentEvent(
  sessionId: string,
  type: ExperimentEventType,
  step: string,
  payload: ExperimentEventPayload,
): void {
  if (typeof window === 'undefined') return;
  const now = new Date().toISOString();
  const event: QueuedEvent = {
    sessionId,
    eventUid: crypto.randomUUID(),
    type,
    step,
    payload,
    occurredAt: now,
    clientTs: now,
  };
  writeQueue([...readQueue(), event]);
  void flushExperimentEvents();
}

export async function flushExperimentEvents(): Promise<void> {
  if (flushing || typeof window === 'undefined') return;
  flushing = true;
  try {
    const queue = readQueue();
    if (queue.length === 0) return;
    const bySession = new Map<string, QueuedEvent[]>();
    for (const event of queue) {
      const list = bySession.get(event.sessionId) ?? [];
      list.push(event);
      bySession.set(event.sessionId, list);
    }

    const sent = new Set<string>();
    for (const [sessionId, events] of bySession) {
      for (let index = 0; index < events.length; index += 50) {
        const chunk = events.slice(index, index + 50);
        try {
          const response = await fetch('/api/workspace/experiment/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({
              sessionId,
              events: chunk.map((event) => ({
                eventUid: event.eventUid,
                type: event.type,
                step: event.step,
                payload: event.payload,
                occurredAt: event.occurredAt,
                clientTs: event.clientTs,
              })),
            }),
          });
          if (response.ok) {
            chunk.forEach((event) => sent.add(event.eventUid));
          }
        } catch {
          // 失敗分はキューに残す
        }
      }
    }

    if (sent.size > 0) {
      writeQueue(readQueue().filter((event) => !sent.has(event.eventUid)));
    }
  } finally {
    flushing = false;
  }
}

export function startExperimentEventQueue(): () => void {
  if (typeof window === 'undefined') return () => {};
  void flushExperimentEvents();
  const interval = window.setInterval(() => {
    void flushExperimentEvents();
  }, FLUSH_INTERVAL_MS);
  const onOnline = () => {
    void flushExperimentEvents();
  };
  const onPageHide = () => {
    void flushExperimentEvents();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      void flushExperimentEvents();
    }
  };
  window.addEventListener('online', onOnline);
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.clearInterval(interval);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
