'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type WorkspaceMode = 'single' | 'multi';

type WorkspaceModeContextValue = {
  mode: WorkspaceMode;
  setMode: (mode: WorkspaceMode) => void;
  toggleMode: () => void;
};

const WorkspaceModeContext =
  createContext<WorkspaceModeContextValue | null>(null);

export function useWorkspaceMode(): WorkspaceModeContextValue {
  const value = useContext(WorkspaceModeContext);
  if (!value) {
    throw new Error(
      'useWorkspaceMode は WorkspaceModeProvider の内側で使用してください',
    );
  }
  return value;
}

export function WorkspaceModeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [mode, setMode] = useState<WorkspaceMode>('multi');
  const toggleMode = useCallback(() => {
    setMode((current) => (current === 'multi' ? 'single' : 'multi'));
  }, []);

  const value = useMemo(
    () => ({ mode, setMode, toggleMode }),
    [mode, toggleMode],
  );

  return (
    <WorkspaceModeContext.Provider value={value}>
      {children}
    </WorkspaceModeContext.Provider>
  );
}
