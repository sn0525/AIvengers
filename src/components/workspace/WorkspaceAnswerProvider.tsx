'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  RagSearchMode,
  WorkspaceCitation,
  WorkspaceCoverage,
} from '@/lib/workspace/rag-types';

export type WorkspaceAnswerSnapshot = {
  messageId: string | null;
  citations: WorkspaceCitation[];
  coverage: WorkspaceCoverage | null;
  searchMode: RagSearchMode;
  sourceCount: number;
};

type WorkspaceAnswerContextValue = {
  answer: WorkspaceAnswerSnapshot | null;
  activeMarker: number | null;
  showAnswer: (answer: WorkspaceAnswerSnapshot) => void;
  selectCitation: (marker: number | null) => void;
};

const WorkspaceAnswerContext =
  createContext<WorkspaceAnswerContextValue | null>(null);

export function useWorkspaceAnswer(): WorkspaceAnswerContextValue {
  const value = useContext(WorkspaceAnswerContext);
  if (!value) {
    throw new Error(
      'useWorkspaceAnswer は WorkspaceAnswerProvider の内側で使用してください',
    );
  }
  return value;
}

export function WorkspaceAnswerProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [answer, setAnswer] = useState<WorkspaceAnswerSnapshot | null>(null);
  const [activeMarker, setActiveMarker] = useState<number | null>(null);

  const showAnswer = useCallback((next: WorkspaceAnswerSnapshot) => {
    setAnswer(next);
    setActiveMarker(null);
  }, []);

  const selectCitation = useCallback((marker: number | null) => {
    setActiveMarker(marker);
  }, []);

  const value = useMemo(
    () => ({ answer, activeMarker, showAnswer, selectCitation }),
    [answer, activeMarker, showAnswer, selectCitation],
  );

  return (
    <WorkspaceAnswerContext.Provider value={value}>
      {children}
    </WorkspaceAnswerContext.Provider>
  );
}
