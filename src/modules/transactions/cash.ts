import type { CashDir, CashTarget } from './dtos';

export const CASH_TARGETS: { id: CashTarget; name: string }[] = [
  { id: 'client', name: 'عميل' },
  { id: 'supplier', name: 'مورد' },
  { id: 'warehouse', name: 'مصاريف مخزن' },
  { id: 'external', name: 'مصاريف خارجية' },
  { id: 'shipping', name: 'شحن (مصاريف عربية)' },
  { id: 'loading', name: 'العمالة (سداد الرصيد)' },
  { id: 'cartons', name: 'رصيد الكراتين (الشفتنة)' },
  { id: 'goods', name: 'بضاعة' },
  { id: 'custody', name: 'عهدة' },
  { id: 'account', name: 'تسوية حساب' },
  { id: 'settlement', name: 'تسوية نقدية' },
];

/** تسوية الحساب بلا نقدية، فالاتجاه فيها عليه/له. */
export const cashDirLabel = (dir: CashDir, target?: CashTarget) =>
  target === 'account'
    ? dir === 'out' ? { title: 'عليه', hint: 'يزيد المستحق عليه' } : { title: 'له', hint: 'يقلل المستحق عليه' }
    : dir === 'out' ? { title: 'صرف', hint: 'خروج نقدية' } : { title: 'توريد', hint: 'دخول نقدية' };

/** الأحدث استخداماً أولاً، والباقي بترتيبه الأصلي. */
export function byRecent<T extends { id: string }>(items: T[], recent: string[] = []): T[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  const at = (x: T) => rank.get(x.id) ?? recent.length;
  return [...items].sort((a, b) => at(a) - at(b));
}
