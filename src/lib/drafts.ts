'use client';

import { useEffect, useState } from 'react';

// مسودات الفاتورة وكشف العربية: محفوظة على الجهاز لكل مستخدم وحده، ولمدة 7 أيام.
export interface StoredDraft<T = unknown> {
  id: string;
  type: 'invoice' | 'manifest';
  title: string;
  /** اسم الطرف */
  party: string;
  updatedAt: number;
  /** الفاتورة أو الكشف الجاري تعديله؛ فارغ = مستند جديد */
  refId?: string;
  /** بيانات المستند وقت فتحه للتعديل، لمعرفة هل تغيّر على السيرفر بعدها */
  base?: string;
  data: T;
}

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const CHANGED = 'dafater:drafts';
const FLUSH = 'dafater:flush-drafts';
const keyOf = (userId: string) => `dafater-drafts:${userId}`;

/** مسودات مفتوحة الآن في محرر داخل هذه الصفحة: لا تُعرض للإكمال مرة ثانية. */
const openIds = new Set<string>();

function read(userId: string): StoredDraft[] {
  try {
    const list = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]');
    return Array.isArray(list) ? list.filter((d) => d?.id && Date.now() - d.updatedAt < KEEP_MS) : [];
  } catch { return []; }
}

function write(userId: string, list: StoredDraft[]): boolean {
  try {
    if (list.length) localStorage.setItem(keyOf(userId), JSON.stringify(list));
    else localStorage.removeItem(keyOf(userId));
  } catch { return false; } // مساحة التخزين ممتلئة أو ممنوعة
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

export const newDraftId = () => `d_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
export const putDraft = (userId: string, d: StoredDraft) => write(userId, [d, ...read(userId).filter((x) => x.id !== d.id)]);
export const removeDraft = (userId: string, id: string) => {
  const list = read(userId);
  if (list.some((d) => d.id === id)) write(userId, list.filter((d) => d.id !== id));
};
export function markDraftOpen(id: string) {
  openIds.add(id);
  window.dispatchEvent(new Event(CHANGED));
  return () => { openIds.delete(id); window.dispatchEvent(new Event(CHANGED)); };
}

/** مسودات المستخدم غير المفتوحة الآن، الأحدث أولاً. */
export function useDrafts(userId: string | undefined): StoredDraft[] {
  const [list, setList] = useState<StoredDraft[]>([]);
  useEffect(() => {
    if (!userId) return;
    // حذف ما انتهت مدته من الجهاز نفسه، لا من العرض فقط
    const kept = read(userId);
    try { if (JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]').length !== kept.length) write(userId, kept); } catch { write(userId, []); }
    const load = () => setList(read(userId).filter((d) => !openIds.has(d.id)).sort((a, b) => b.updatedAt - a.updatedAt));
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener('storage', load);
    return () => { window.removeEventListener(CHANGED, load); window.removeEventListener('storage', load); };
  }, [userId]);
  return list;
}

export function onFlushDrafts(fn: () => void) {
  window.addEventListener(FLUSH, fn);
  return () => window.removeEventListener(FLUSH, fn);
}

let leaving = false;
/** الخروج من البرنامج (خمول، انتهاء الجلسة، زر الخروج): حفظ المسودات فوراً، وبدون سؤال المتصفح. */
export function leaveApp() {
  leaving = true;
  window.dispatchEvent(new Event(FLUSH));
}
export const isLeaving = () => leaving;
/** دخول جديد بدون إعادة تحميل الصفحة */
export const enterApp = () => { leaving = false; };
