'use client';

// مكان قائمة الأقسام: أعلى الصفحة (الأصل) أو جانبها. اختيار لكل جهاز، من الإعدادات.
import { useSyncExternalStore } from 'react';

export type NavPlace = 'top' | 'side';
const KEYS = { place: 'dafater-nav-place', mini: 'dafater-nav-mini' } as const;
const CHANGE = 'dafater:nav-layout';

function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* التخزين مقفول: يبقى الشكل الأصلي */ }
  window.dispatchEvent(new Event(CHANGE));
}
function subscribe(cb: () => void) {
  window.addEventListener(CHANGE, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(CHANGE, cb); window.removeEventListener('storage', cb); };
}

export const setNavPlace = (p: NavPlace) => write(KEYS.place, p);
export const setNavMini = (mini: boolean) => write(KEYS.mini, mini ? '1' : '');

export function useNavLayout(): { place: NavPlace; mini: boolean } {
  const place = useSyncExternalStore(subscribe, () => (read(KEYS.place) === 'side' ? 'side' : 'top'), () => 'top' as const);
  const mini = useSyncExternalStore(subscribe, () => read(KEYS.mini) === '1', () => false);
  return { place, mini };
}
