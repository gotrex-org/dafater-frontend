'use client';

import { useAuth } from '@/lib/auth';
import { goTo } from '@/lib/push';
import type { AppNotification } from './api';
import { useSetRead } from './hooks';

/** فتح إشعار: يُعلَّم مقروءاً، ثم الخزنة أو كشف الحساب لمن له الصلاحية. */
export function useOpenNotification() {
  const { can } = useAuth();
  const setRead = useSetRead();
  return (n: AppNotification) => {
    if (!n.readAt) setRead.mutate({ id: n.id, read: true });
    if (n.url && can(n.url.startsWith('/ledger') ? 'ledger' : 'treasury')) goTo(n.url);
  };
}
