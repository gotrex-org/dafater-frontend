'use client';

import { fmtDateTime } from '@/lib/format';
import type { AppNotification } from '../api';
import { useSetRead } from '../hooks';

export function NotificationItem({ n, onOpen }: { n: AppNotification; onOpen: (n: AppNotification) => void }) {
  const setRead = useSetRead();
  return (
    <div className="ntf-item" data-unread={!n.readAt}>
      <button type="button" className="ntf-main" onClick={() => onOpen(n)}>
        <b>{n.title}</b>
        <span className="ntf-body">{n.body}</span>
        <span className="ntf-time">{fmtDateTime(n.createdAt)}</span>
      </button>
      <button
        type="button" className="btn btn-ghost btn-sm" disabled={setRead.isPending}
        style={n.readAt ? { background: 'none', borderColor: 'transparent', color: 'var(--ink-soft)' } : undefined}
        title={n.readAt ? 'إعادة الإشعار إلى غير المقروء' : undefined}
        onClick={() => setRead.mutate({ id: n.id, read: !n.readAt })}
      >
        {n.readAt ? '✓ مقروء' : 'تحديد كمقروء'}
      </button>
    </div>
  );
}
