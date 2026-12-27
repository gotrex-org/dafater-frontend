'use client';

import { useState } from 'react';
import { Pagination } from '@/components/common';
import { fmtDateTime, money } from '@/lib/format';
import { useClosingHistory } from '../hooks';
import { diffClass, diffLabel, diffOf } from './diff';

export function ClosingHistory({ treasuryId, currency }: { treasuryId: string; currency: 'EGP' | 'USD' }) {
  const [page, setPage] = useState(1);
  const { data } = useClosingHistory({ treasuryId, page, pageSize: 10 });
  if (!data?.meta.total) return null;
  return (
    <div className="card closing-card">
      <h3>التقفيلات السابقة</h3>
      <ul className="closing-list">
        {data.data.map((c) => {
          const diff = diffOf(c.actual, c.system);
          return (
            <li key={c.id}>
              <b>{fmtDateTime(c.createdAt)}</b>
              <span>معك {money(c.actual, currency)} · البرنامج {money(c.system, currency)}</span>
              <b className={diffClass(diff)}>{diffLabel(diff, currency)}</b>
              {!!c.oldChanges && <span>⚠️ تغييرات على حركات قديمة قبله: {c.oldChanges}</span>}
              {c.note && <span>ملاحظة: {c.note}</span>}
            </li>
          );
        })}
      </ul>
      <Pagination meta={data.meta} onPage={setPage} />
    </div>
  );
}
