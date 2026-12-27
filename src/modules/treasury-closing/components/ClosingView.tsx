'use client';

import { PageTitle } from '@/components/common';
import { useClosingStatus } from '../hooks';
import { ClosingCard } from './ClosingCard';
import { ClosingHistory } from './ClosingHistory';

export function ClosingView() {
  const { data, isLoading } = useClosingStatus();
  return (
    <>
      <PageTitle title="تقفيل الخزنة" subtitle="قارن المبلغ الموجود معك برصيد البرنامج، ثم أكّد التقفيل" />
      {data?.map((s) => (
        <section key={s.treasuryId} className="closing">
          <ClosingCard s={s} />
          <ClosingHistory treasuryId={s.treasuryId} currency={s.currency} />
        </section>
      ))}
      {!data?.length && <div className="empty">{isLoading ? 'جاري التحميل…' : 'لا توجد خزنة للتقفيل'}</div>}
    </>
  );
}
