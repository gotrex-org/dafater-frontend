'use client';

// لون ثابت لكل مستخدم في القوائم التي تجمع حركات أكثر من مستخدم (سجل النشاط، الخزنة).
// اللون الأساسي من حروف الاسم، وإذا سبقه إليه مستخدم أقدم يأخذ الأحدث لوناً جديداً.
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

const BASE = ['#0f6e5c', '#b23a2e', '#2c5a86', '#b98a2e', '#7a3e9d', '#0b7285', '#a83232'];
const EXTRA = ['#4d7c0f', '#be185d', '#78350f', '#1d4ed8', '#334155', '#111111'];
const UNKNOWN = '#8a8a8a'; // مستخدم محذوف أو تغيّر اسمه

// الأحمران في BASE لا تفرّق بينهما العين، فيُحسبان لوناً واحداً
const look = (c: string) => (c === '#a83232' ? '#b23a2e' : c);

// names بترتيب الإضافة: إضافة مستخدم جديد لا تغيّر لون من قبله
export function assignColors(names: string[]): Map<string, string> {
  const colors = new Map<string, string>();
  const taken = new Set<string>();
  let extra = 0;
  for (const name of new Set(names)) {
    let color = BASE[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % BASE.length];
    if (taken.has(look(color))) {
      color = EXTRA[extra] ?? `hsl(${Math.round((extra * 137.508) % 360)} 60% 32%)`;
      extra++;
    }
    taken.add(look(color));
    colors.set(name, color);
  }
  return colors;
}

export function useUserColors() {
  const { data } = useQuery({ queryKey: ['users', 'colors'], queryFn: () => api.get<string[]>('/auth/staff'), staleTime: 5 * 60_000 });
  return useMemo(() => {
    const byName = assignColors(data ?? []);
    const colorFor = (name?: string | null) => (name && byName.get(name)) || UNKNOWN;
    // خلفية السطر: نفس اللون بدرجة خفيفة لا تؤثر على القراءة
    const rowTint = (name?: string | null) => (name ? `color-mix(in srgb, ${colorFor(name)} 14%, transparent)` : 'transparent');
    return { colorFor, rowTint };
  }, [data]);
}
