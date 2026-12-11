// src/lib/useStepLog.ts
'use client';

import { useEffect } from 'react';
import { enterStep, exitStep } from './logger';

// 工程の画面コンポーネントの先頭で呼ぶ。例: useStepLog('step1');
export function useStepLog(step: string): void {
  useEffect(() => {
    enterStep(step);
    return () => exitStep(step);
  }, [step]);
}