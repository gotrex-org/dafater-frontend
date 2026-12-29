'use client';

import { useEffect, useRef, useState } from 'react';
import { goTo } from '@/lib/push';
import { PushToggle } from '@/components/PushToggle';
import { useNotifications, useReadAll, useUnreadCount } from '../hooks';
import { useOpenNotification } from '../useOpenNotification';
import { NotificationItem } from './NotificationItem';

const PREVIEW = 6;

function Panel({ unread, close }: { unread: number; close: () => void }) {
  const { data, isLoading } = useNotifications({ page: 1, pageSize: PREVIEW });
  const readAll = useReadAll();
  const open = useOpenNotification();
  const rows = data?.data ?? [];
  return (
    <div className="ntf-panel" role="dialog" aria-label="الإشعارات">
      <div className="ntf-head">
        <b>الإشعارات</b>
        {unread > 0 && (
          <button className="btn btn-ghost btn-sm" disabled={readAll.isPending} onClick={() => readAll.mutate()}>تحديد الكل كمقروء</button>
        )}
      </div>
      <div className="ntf-list">
        {rows.map((n) => <NotificationItem key={n.id} n={n} onOpen={(x) => { open(x); close(); }} />)}
        {!rows.length && <p className="ntf-empty">{isLoading ? 'جاري التحميل…' : 'لا توجد إشعارات حتى الآن'}</p>}
      </div>
      <div className="ntf-foot">
        <button className="btn btn-primary btn-sm" onClick={() => { goTo('/notifications'); close(); }}>عرض المزيد</button>
        <PushToggle className="btn btn-ghost btn-sm" />
      </div>
    </div>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { data } = useUnreadCount();
  const unread = data?.count ?? 0;

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      const t = e.target as Element;
      // شرح التفعيل يُعرض خارج القائمة، والضغط فيه لا يغلقها
      if (!box.current?.contains(t) && !t.closest('.push-help')) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="ntf" ref={box}>
      <button
        className="ntf-bell" aria-expanded={open} aria-label={unread ? `الإشعارات، ${unread} غير مقروء` : 'الإشعارات'}
        title="الإشعارات" onClick={() => setOpen((o) => !o)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && <span className="ntf-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && <Panel unread={unread} close={() => setOpen(false)} />}
    </div>
  );
}
