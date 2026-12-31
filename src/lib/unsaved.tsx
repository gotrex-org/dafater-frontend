'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import { isLeaving } from './drafts';

interface UnsavedCtx {
  isDirty: boolean;
  setDirty: (v: boolean) => void;
}

const Ctx = createContext<UnsavedCtx>({ isDirty: false, setDirty: () => {} });

export function UnsavedProvider({ children }: { children: React.ReactNode }) {
  const [isDirty, setDirty] = useState(false);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (isLeaving()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  return <Ctx.Provider value={{ isDirty, setDirty }}>{children}</Ctx.Provider>;
}

export function useUnsaved() {
  return useContext(Ctx);
}

export function useWarnOnLeave(isDirty: boolean) {
  const { setDirty } = useUnsaved();
  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);
}
