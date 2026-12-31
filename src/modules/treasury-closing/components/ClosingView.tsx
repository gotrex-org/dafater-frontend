'use client';

import { PageTitle } from '@/components/common';
import { fmtDateTime, money } from '@/lib/format';
import type { ClosingStatus } from '../api';
import { useClosingStatus } from '../hooks';
import { ClosingCard } from './ClosingCard';
import { ClosingHistory } from './ClosingHistory';
import { diffClass, diffLabel, diffOf } from './diff';

// مقفولة حتى يفتحها. المبلغ المكتوب يبقى عند قفلها.
function ClosingSection({ s }: { s: ClosingStatus }) {
  const old = s.changes.filter((c) => c.kind !== 'new').length;
  const lastDiff = s.last ? diffOf(s.last.actual, s.last.system) : 0;
  return (
    <details className="closing">
      <summary className="card">
        <span className="closing-name">{s.name}</span>
        <span className="closing-now"><small>رصيد البرنامج الآن</small><b>{money(s.balance, s.currency)}</b></span>
        <span className="closing-prev">
          {s.last ? (
            <>
              <span><small>آخر تقفيل: {fmtDateTime(s.last.createdAt)}</small><b>{money(s.last.actual, s.currency)}</b></span>
              <small className={diffClass(lastDiff)}>{diffLabel(lastDiff, s.currency)}</small>
            </>
          ) : <small>لم يتم تقفيلها بعد</small>}
        </span>
        {!!old && <small>⚠️ تغييرات على حركات قديمة: {old}</small>}
      </summary>
      <div className="closing-body">
        <ClosingCard s={s} />
        <ClosingHistory treasuryId={s.treasuryId} currency={s.currency} />
      </div>
    </details>
  );
}

export function ClosingView() {
  const { data, isLoading } = useClosingStatus();
  return (
    <>
      <PageTitle title="تقفيل الخزنة" subtitle="قارن المبلغ الموجود معك برصيد البرنامج، ثم أكّد التقفيل" />
      {!!data?.length && (
        <div className="closing-grid">
          {data.map((s) => <ClosingSection key={s.treasuryId} s={s} />)}
        </div>
      )}
      {!data?.length && <div className="empty">{isLoading ? 'جاري التحميل…' : 'لا توجد خزنة للتقفيل'}</div>}
    </>
  );
}
