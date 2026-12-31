'use client';

import { useWhatsAppCounts } from '../hooks';

/** عدد الرسائل الجديدة بجانب «وارد واتساب». لا يظهر لو لا توجد رسائل جديدة. */
export function WhatsAppBadge() {
  const { data } = useWhatsAppCounts();
  if (!data?.new) return null;
  return <b className="task-badge" aria-label={`${data.new} رسالة جديدة`}>{data.new > 99 ? '99+' : data.new}</b>;
}
