'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';
import { useNavigationGuard } from './useNavigationGuard';
import { markDraftOpen, newDraftId, onFlushDrafts, putDraft, removeDraft, type StoredDraft } from './drafts';

const SAVE_AFTER_MS = 1000;

/**
 * هل تغيّرت البيانات عن حالتها عند الفتح؟ `rebase` يتغيّر عندما تملأ الشاشة نفسها خانات
 * تلقائياً (كالأصناف المثبتة)، فتُعتبر الحالة الجديدة هي الأصل ما لم يكن المستخدم كتب شيئاً.
 */
export function useChanged(signature: string, rebase: unknown = null, startsChanged = false) {
  const base = useRef<string | null>(startsChanged ? null : signature);
  const lastRebase = useRef(rebase);
  const changed = useRef(startsChanged);
  if (lastRebase.current !== rebase) {
    lastRebase.current = rebase;
    if (!changed.current) base.current = signature;
  }
  changed.current = base.current !== signature;
  return changed.current;
}

interface Options<T> {
  type: StoredDraft['type'];
  /** المسودة التي فُتح منها المحرر */
  restored?: StoredDraft<T>;
  refId?: string;
  base?: string;
  title: string;
  party: string;
  data: T;
  /** ما يُقارن لمعرفة التغيير (بدون الأرقام التلقائية) */
  signature: string;
  rebase?: unknown;
}

/** حفظ تلقائي لمسودة المحرر، وسؤال الإغلاق، وحذف المسودة بعد الحفظ. */
export function useDraft<T>({ type, restored, refId, base, title, party, data, signature, rebase }: Options<T>) {
  const { user } = useAuth();
  // المستخدم الذي فتح المحرر، حتى لو تغيّر الدخول قبل الحفظ الأخير
  const [userId] = useState(user?.id ?? '');
  // بيانات السيرفر وقت الفتح، لا بعد تحديث لاحق والمحرر مفتوح
  const [openBase] = useState(base);
  const [id] = useState(() => restored?.id ?? newDraftId());
  const [finished, setFinished] = useState(false);
  const closed = useRef(false);
  const dirty = useChanged(signature, rebase, !!restored) && !finished;

  const store = () => {
    if (closed.current || !dirty || !userId) return true;
    return putDraft(userId, { id, type, title, party, updatedAt: Date.now(), refId, base: openBase, data });
  };
  const latest = useRef(store);
  latest.current = store;

  const finish = () => {
    closed.current = true;
    setFinished(true);
    if (userId) removeDraft(userId, id);
  };

  // فتح مسودة بدون تعديلها لا يغيّر وقت حفظها
  const lastStored = useRef(restored ? signature : null);
  const sigRef = useRef(signature);
  sigRef.current = signature;
  useEffect(() => {
    if (closed.current) return;
    if (!dirty) { if (lastStored.current !== null) { lastStored.current = null; removeDraft(userId, id); } return; }
    if (lastStored.current === signature) return;
    const t = setTimeout(() => { lastStored.current = signature; latest.current(); }, SAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [signature, dirty, userId, id]);

  useEffect(() => {
    const release = markDraftOpen(id);
    const flush = () => { if (lastStored.current !== sigRef.current) latest.current(); };
    const off = onFlushDrafts(flush);
    window.addEventListener('beforeunload', flush);
    return () => { flush(); release(); off(); window.removeEventListener('beforeunload', flush); };
  }, [id]);

  const confirmClose = useNavigationGuard(dirty, { saveDraft: store, discard: finish });
  return { dirty, confirmClose, finish };
}
