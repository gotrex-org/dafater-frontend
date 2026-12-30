'use client';

// لون ثابت لكل مستخدم في القوائم التي تجمع حركات أكثر من مستخدم (سجل النشاط، الخزنة).
// اللون بترتيب المستخدم وليس بحروف اسمه، فلا يتكرر لون بين مستخدمين.
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

const COLORS = [
  '#0f6e5c', '#c2410c', '#1d4ed8', '#7e22ce', '#a16207', '#be185d',
  '#0e7490', '#4d7c0f', '#78350f', '#b91c1c', '#4338ca', '#334155',
];
const UNKNOWN = '#8a8a8a'; // مستخدم محذوف أو تغيّر اسمه

export function colorAt(i: number): string {
  // بعد الألوان المختارة: درجات موزعة لا تتكرر
  return COLORS[i] ?? `hsl(${Math.round((i * 137.508) % 360)} 60% 32%)`;
}

export function useUserColors() {
  const { data } = useQuery({ queryKey: ['users', 'colors'], queryFn: () => api.get<string[]>('/auth/staff'), staleTime: 5 * 60_000 });
  return useMemo(() => {
    const byName = new Map([...new Set(data ?? [])].map((name, i) => [name, colorAt(i)]));
    const colorFor = (name?: string | null) => (name && byName.get(name)) || UNKNOWN;
    // خلفية السطر: نفس اللون بدرجة خفيفة لا تؤثر على القراءة
    const rowTint = (name?: string | null) => (name ? `color-mix(in srgb, ${colorFor(name)} 14%, transparent)` : 'transparent');
    return { colorFor, rowTint };
  }, [data]);
}
