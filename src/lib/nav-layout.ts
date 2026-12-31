'use client';

// شكل البرنامج: مكان قائمة الأقسام (أعلى الصفحة أو جانبها) وحجم الخط. اختيار لكل جهاز، من الإعدادات.
import { useSyncExternalStore } from 'react';

export type NavPlace = 'top' | 'side';
export type FontSize = 'small' | 'medium' | 'large';
const KEYS = { place: 'dafater-nav-place', mini: 'dafater-nav-mini', font: 'dafater-font-size' } as const;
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

const asFont = (v: string | null): FontSize => (v === 'small' || v === 'medium' ? v : 'large');

// الأحجام نفسها في globals.css. «كبير» هو الأصل، فلا يحتاج data-font.
export function setFontSize(size: FontSize) {
  if (size === 'large') delete document.documentElement.dataset.font;
  else document.documentElement.dataset.font = size;
  write(KEYS.font, size);
  window.dispatchEvent(new Event('resize')); // مكان عناوين الجداول المثبتة يُحسب من جديد
}

export function useFontSize(): FontSize {
  return useSyncExternalStore(subscribe, () => asFont(read(KEYS.font)), () => 'large' as const);
}

export function useNavLayout(): { place: NavPlace; mini: boolean } {
  const place = useSyncExternalStore(subscribe, () => (read(KEYS.place) === 'side' ? 'side' : 'top'), () => 'top' as const);
  const mini = useSyncExternalStore(subscribe, () => read(KEYS.mini) === '1', () => false);
  return { place, mini };
}
