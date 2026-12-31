'use client';

import { usePendingCount } from '../hooks';

/** عداد أحمر بجانب «مهام معلقة». لا يظهر لو لا توجد مهام. */
export function TasksBadge() {
  const count = usePendingCount();
  if (!count) return null;
  return <b className="task-badge" aria-label={`${count} مهام معلقة`}>{count > 99 ? '99+' : count}</b>;
}
