import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceChatMessage } from './chat-types';
import type { WorkspaceContext } from './repository';

const { streamMock } = vi.hoisted(() => ({
  streamMock: vi.fn(),
}));

vi.mock('../ai/deepseek', () => ({
  streamChatCompletion: streamMock,
}));

import {
  OrchestratorError,
  runWorkspaceAgents,
  truncateAtSentence,
  type OrchestratorEvent,
} from './orchestrator';

const context: WorkspaceContext = {
  project: {
    id: 'project-1',
    name: 'AIvengers',
    description: 'テスト',
    createdAt: '2026-12-03T00:00:00.000Z',
    updatedAt: '2026-12-03T00:00:00.000Z',
  },
  steps: [
    {
      id: 'step-1',
      projectId: 'project-1',
      ordinal: 1,
      name: '要件定義',
      status: 'active',
      startedAt: null,
      completedAt: null,
    },
  ],
  documents: [],
  decisions: [
    {
      id: 'decision-1',
      projectId: 'project-1',
      code: 'D-01',
      body: '条件は被験者内比較とする',
      rationale: '',
      status: 'agreed',
      createdAt: '2026-12-03T00:00:00.000Z',
    },
  ],
};

const question = '設計をレビューしてください';
const history: WorkspaceChatMessage[] = [
  {
    id: 'message-1',
    conversationId: 'conversation-1',
    role: 'user',
    expertId: null,
    content: question,
    reasoning: null,
    tokensIn: 0,
    tokensOut: 0,
    latencyMs: null,
    createdAt: '2026-12-03T00:00:00.000Z',
  },
];

let callCount = 0;
let failCalls = new Set<number>();

function installStreamMock() {
  callCount = 0;
  streamMock.mockImplementation(() => {
    callCount += 1;
    const call = callCount;
    return (async function* () {
      if (failCalls.has(call)) {
        throw new Error(`失敗${call}`);
      }
      yield { delta: `回答${call}` };
      yield { reasoning: `思考${call}` };
      yield {
        usage: { promptTokens: 10, completionTokens: 5 },
      };
    })();
  });
}

beforeEach(() => {
  failCalls = new Set<number>();
  streamMock.mockReset();
  installStreamMock();
});

describe('runWorkspaceAgents', () => {
  it('runs planner → architect → engineer → critic → integrator in order', async () => {
    const events: OrchestratorEvent[] = [];
    const result = await runWorkspaceAgents({
      context,
      question,
      history,
      onEvent: (event) => events.push(event),
    });

    const starts = events
      .filter(
        (event) => event.type === 'agent' && event.status === 'start',
      )
      .map((event) =>
        event.type === 'agent' ? event.expertId : '',
      );
    expect(starts).toEqual([
      'planner',
      'architect',
      'engineer',
      'critic',
      'integrator',
    ]);
    expect(result.results.map((item) => item.status)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
    ]);
    expect(result.results.map((item) => item.ordinal)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(result.final.agentId).toBe('integrator');
    expect(result.final.content).toBe('回答5');
    expect(result.usage).toEqual({
      promptTokens: 50,
      completionTokens: 25,
    });
    expect(streamMock).toHaveBeenCalledTimes(5);
  });

  it('truncates prior output at a sentence boundary within 1,200 chars', () => {
    const noBoundary = 'あ'.repeat(1300);
    const clipped = truncateAtSentence(noBoundary);
    expect(clipped.length).toBe(1200);
    expect(clipped.endsWith('…')).toBe(true);

    const withBoundary = `${'あ'.repeat(1000)}。${'い'.repeat(500)}`;
    const clippedAtBoundary = truncateAtSentence(withBoundary);
    expect(clippedAtBoundary.endsWith('。…')).toBe(true);
    expect(clippedAtBoundary.length).toBeLessThanOrEqual(1200);
    expect(truncateAtSentence('短い')).toBe('短い');
  });

  it('continues after one agent failure and still returns the integrator answer', async () => {
    failCalls = new Set([2]);
    const events: OrchestratorEvent[] = [];
    const result = await runWorkspaceAgents({
      context,
      question,
      history,
      onEvent: (event) => events.push(event),
    });

    expect(streamMock).toHaveBeenCalledTimes(5);
    expect(result.results[1]).toMatchObject({
      agentId: 'architect',
      status: 'failed',
      error: '失敗2',
    });
    expect(result.results[2].status).toBe('done');
    expect(result.final.agentId).toBe('integrator');
    expect(result.final.content).toBe('回答5');

    const failedEvents = events.filter(
      (event) =>
        event.type === 'agent' &&
        event.status === 'failed' &&
        event.expertId === 'architect',
    );
    expect(failedEvents).toHaveLength(1);

    const integratorCall: unknown = streamMock.mock.calls[4]?.[0];
    expect(JSON.stringify(integratorCall)).toContain('設計（失敗）');
  });

  it('throws when all five agents fail', async () => {
    failCalls = new Set([1, 2, 3, 4, 5]);

    let caught: unknown = null;
    try {
      await runWorkspaceAgents({
        context,
        question,
        history,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(OrchestratorError);
    if (caught instanceof OrchestratorError) {
      expect(caught.code).toBe('ALL_AGENTS_FAILED');
      expect(caught.results).toHaveLength(5);
      expect(caught.results.every((item) => item.status === 'failed')).toBe(
        true,
      );
    }
    expect(streamMock).toHaveBeenCalledTimes(5);
  });
});
