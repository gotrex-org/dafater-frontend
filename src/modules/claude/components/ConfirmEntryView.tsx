'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { money, todayISO } from '@/lib/format';
import { takeTarget } from '@/lib/push';
import type { EntryState, PreparedEntry } from '../dtos';
import { useDecideEntry, usePreparedEntry } from '../hooks';
import { ClaudeCard } from './ClaudeCard';

const CLOSED: Record<Exclude<EntryState, 'pending'>, string> = {
  posted: 'تم تسجيل الحركة ✓',
  cancelled: 'هذه الحركة ملغاة، ولم تُسجَّل',
  expired: 'انتهت مهلة التأكيد، ولم تُسجَّل الحركة. اطلب من Claude تجهيزها مرة أخرى',
  posting: 'نتيجة التسجيل غير معروفة. راجع حركة الخزنة قبل إعادة التسجيل',
};

function rows(e: PreparedEntry): [string, string | null][] {
  const move = e.direction === 'move';
  return [
    ['الجهة', [e.target, e.account].filter(Boolean).join(': ') || null],
    [move ? 'من خزنة' : 'الخزنة', e.treasury],
    ['إلى خزنة', e.toTreasury],
    ['المخزن', e.warehouse],
    ['البند', e.category],
    ['سعر الوكيل', e.exchange && String(e.exchange.rate)],
    [move ? 'المبلغ المستلم' : 'المبلغ في الخزنة', e.exchange && money(e.exchange.amount, e.exchange.currency)],
    ['التاريخ', e.date + (e.date === todayISO() ? ' (اليوم)' : '')],
    ['ملاحظة', e.note],
  ];
}

export function ConfirmEntryView({ id }: { id: string }) {
  const { user } = useAuth();
  const { data: entry, error } = usePreparedEntry(id, !!user);
  const decide = useDecideEntry(id);

  const act = (action: 'confirm' | 'cancel') => {
    if (decide.isPending) return;
    decide.mutate(action, { onSuccess: () => { takeTarget(); } });
  };

  return (
    <ClaudeCard>
      {error ? <p className="err-text" role="alert">{(error as Error).message}</p>
        : !entry ? <p className="muted">جاري التحميل…</p> : (
          <>
            <div className="tg">حركة مجهّزة من Claude</div>
            <h1 className={`claude-amount ${entry.direction}`}>
              <span>{entry.title}</span>
              <b>{money(entry.amount, entry.currency)}</b>
            </h1>
            <dl className="claude-rows">
              {rows(entry).filter(([, v]) => v).map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {entry.state === 'pending' ? (
              <>
                <p className="muted claude-hint">لم تُسجَّل بعد. راجع البيانات قبل التأكيد.</p>
                {decide.error && <p className="err-text" role="alert">{(decide.error as Error).message}</p>}
                <div className="claude-actions">
                  <button className="btn btn-primary" onClick={() => act('confirm')} disabled={decide.isPending}>
                    {decide.isPending ? 'جاري التنفيذ…' : 'تم'}
                  </button>
                  <button className="btn btn-ghost" onClick={() => act('cancel')} disabled={decide.isPending}>إلغاء</button>
                </div>
              </>
            ) : (
              <>
                <p className={`claude-state ${entry.state}`} role="status">{CLOSED[entry.state]}</p>
                <Link className="btn btn-ghost" href="/">فتح دفاتر</Link>
              </>
            )}
          </>
        )}
    </ClaudeCard>
  );
}
