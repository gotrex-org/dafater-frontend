'use client';

import { useState } from 'react';
import { PageTitle, Pagination } from '@/components/common';
import type { NotificationStatus } from '../api';
import { useNotifications, useReadAll, useUnreadCount } from '../hooks';
import { useOpenNotification } from '../useOpenNotification';
import { NotificationItem } from './NotificationItem';

const FILTERS: { key: NotificationStatus; label: string }[] = [
  { key: '', label: 'الكل' }, { key: 'unread', label: 'غير المقروء' }, { key: 'read', label: 'المقروء' },
];

export function NotificationsView() {
  const [status, setStatus] = useState<NotificationStatus>('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useNotifications({ page, pageSize: 20, status });
  const { data: unread } = useUnreadCount();
  const readAll = useReadAll();
  const open = useOpenNotification();
  const rows = data?.data ?? [];
  const count = unread?.count ?? 0;
  // قراءة آخر إشعار في آخر صفحة من «غير المقروء» تنقص الصفحات
  if (data && page > data.meta.totalPages) setPage(data.meta.totalPages);

  return (
    <>
      <PageTitle title="الإشعارات" subtitle="كل إشعارات الخزن بتواريخها" />
      <div className="toolbar" style={{ gap: 8, flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button key={f.key} className={`btn btn-sm ${status === f.key ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setStatus(f.key); setPage(1); }}>
            {f.label}{f.key === 'unread' && count > 0 ? ` (${count})` : ''}
          </button>
        ))}
        {count > 0 && (
          <button className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto' }} disabled={readAll.isPending} onClick={() => readAll.mutate()}>
            تحديد الكل كمقروء
          </button>
        )}
      </div>
      <div className="card">
        {rows.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />)}
        {!rows.length && (
          <p className="ntf-empty">{isLoading ? 'جاري التحميل…' : status === 'unread' ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات حتى الآن'}</p>
        )}
        {data && <Pagination meta={data.meta} onPage={setPage} />}
      </div>
    </>
  );
}
