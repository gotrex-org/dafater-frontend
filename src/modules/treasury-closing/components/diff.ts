import { money } from '@/lib/format';

export const diffOf = (actual: number, system: number) => Math.round((actual - system) * 100) / 100;

export function diffLabel(diff: number, currency: 'EGP' | 'USD') {
  if (!diff) return 'مطابق ✓';
  return `${diff > 0 ? 'زيادة' : 'عجز'} ${money(Math.abs(diff), currency)}`;
}
export const diffClass = (diff: number) => (diff ? 'deb' : 'cre');
