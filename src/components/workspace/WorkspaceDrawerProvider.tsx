'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type WorkspaceDrawerContextValue = {
  leftOpen: boolean;
  rightOpen: boolean;
  openLeft: () => void;
  closeLeft: () => void;
  openRight: () => void;
  closeRight: () => void;
};

const WorkspaceDrawerContext =
  createContext<WorkspaceDrawerContextValue | null>(null);

export function useWorkspaceDrawer(): WorkspaceDrawerContextValue {
  const value = useContext(WorkspaceDrawerContext);
  if (!value) {
    throw new Error(
      'useWorkspaceDrawer は WorkspaceDrawerProvider の内側で使用してください',
    );
  }
  return value;
}

export function WorkspaceDrawerProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  const openLeft = useCallback(() => {
    setRightOpen(false);
    setLeftOpen(true);
  }, []);
  const closeLeft = useCallback(() => setLeftOpen(false), []);
  const openRight = useCallback(() => {
    setLeftOpen(false);
    setRightOpen(true);
  }, []);
  const closeRight = useCallback(() => setRightOpen(false), []);

  // デスクトップ幅に戻ったら、その幅では不要なドロワーを閉じる。
  useEffect(() => {
    const lg = window.matchMedia('(min-width: 1024px)');
    const xl = window.matchMedia('(min-width: 1280px)');
    const handleChange = () => {
      if (lg.matches) setLeftOpen(false);
      if (xl.matches) setRightOpen(false);
    };
    lg.addEventListener('change', handleChange);
    xl.addEventListener('change', handleChange);
    return () => {
      lg.removeEventListener('change', handleChange);
      xl.removeEventListener('change', handleChange);
    };
  }, []);

  const value = useMemo(
    () => ({ leftOpen, rightOpen, openLeft, closeLeft, openRight, closeRight }),
    [leftOpen, rightOpen, openLeft, closeLeft, openRight, closeRight],
  );

  return (
    <WorkspaceDrawerContext.Provider value={value}>
      {children}
    </WorkspaceDrawerContext.Provider>
  );
}
