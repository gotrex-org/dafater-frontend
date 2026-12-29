'use client';

import { useAuth } from '@/lib/auth';
import { goTo } from '@/lib/push';
import type { AppNotification } from './api';
import { useSetRead } from './hooks';

/** فتح إشعار: يُعلَّم مقروءاً، ثم الخزنة لمن له صلاحيتها. */
export function useOpenNotification() {
  const { can } = useAuth();
  const setRead = useSetRead();
  return (n: AppNotification) => {
    if (!n.readAt) setRead.mutate({ id: n.id, read: true });
    if (n.url && can('treasury')) goTo(n.url);
  };
}
