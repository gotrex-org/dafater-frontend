'use client';

import { useState } from 'react';
import { MoneyInput } from '@/components/common';
import { fmtDateTime, money } from '@/lib/format';
import { toast } from '@/lib/toast';
import type { ClosingStatus } from '../api';
import { useCloseTreasury } from '../hooks';
import { ClosingChanges } from './ClosingChanges';
import { diffClass, diffLabel, diffOf } from './diff';

export function ClosingCard({ s }: { s: ClosingStatus }) {
  const [actual, setActual] = useState('');
  const [note, setNote] = useState('');
  // الأرقام التي بدأ العد عليها: لو تغيّرت بعدها ننبّه قبل التأكيد
  const [counted, setCounted] = useState<string | null>(null);
  const close = useCloseTreasury();

  const m = (n: number) => money(n, s.currency);
  const value = Number(actual);
  const ready = actual.trim() !== '' && Number.isFinite(value) && value >= 0;
  const diff = diffOf(value, s.balance);
  const moved = ready && counted !== null && counted !== s.seen;
  const warnings = s.changes.filter((c) => c.kind !== 'new');
  const fresh = s.changes.filter((c) => c.kind === 'new');
  const lastDiff = s.last ? diffOf(s.last.actual, s.last.system) : 0;

  const type = (raw: string) => {
    if (!actual) setCounted(s.seen);
    setActual(raw);
  };
  const submit = () => close.mutate(
    { treasuryId: s.treasuryId, actual: value, seen: s.seen, note: note.trim() || undefined },
    { onSuccess: () => { toast.success('تم تقفيل الخزنة'); setActual(''); setNote(''); setCounted(null); } },
  );

  return (
    <div className="card closing-card">
      <h3>{s.name}</h3>
      {s.last ? (
        <p className="closing-last">
          آخر تقفيل: {fmtDateTime(s.last.createdAt)}<br />
          {m(s.last.actual)} · <b className={diffClass(lastDiff)}>{diffLabel(lastDiff, s.currency)}</b>
          {s.last.note && <><br />ملاحظة: {s.last.note}</>}
        </p>
      ) : <p className="closing-last">هذا أول تقفيل. بعده يظهر هنا كل ما يحدث في الخزنة.</p>}

      {!!warnings.length && (
        <div className="closing-warn">
          <b>⚠️ تغييرات على حركات قديمة منذ آخر تقفيل ({warnings.length})</b>
          <ClosingChanges list={warnings} />
        </div>
      )}

      {s.last && (
        <dl className="closing-sum">
          <div><dt>رصيد البرنامج وقت آخر تقفيل</dt><dd>{m(s.last.system)}</dd></div>
          <div><dt>دخل بعده</dt><dd className="cre">{m(s.cashIn)}</dd></div>
          <div><dt>خرج بعده</dt><dd className="deb">{m(s.cashOut)}</dd></div>
          {!!s.oldEffect && <div><dt>أثر تغيير الحركات القديمة</dt><dd>{s.oldEffect > 0 ? 'زاد' : 'نقص'} {m(Math.abs(s.oldEffect))}</dd></div>}
          {!!s.otherEffect && <div><dt>تعديل آخر على الرصيد، مثل الرصيد الافتتاحي</dt><dd>{s.otherEffect > 0 ? 'زاد' : 'نقص'} {m(Math.abs(s.otherEffect))}</dd></div>}
        </dl>
      )}

      <div className="closing-system"><span>رصيد البرنامج الآن</span><b>{m(s.balance)}</b></div>

      <label className="closing-field">
        <span>المبلغ الموجود معك</span>
        <MoneyInput value={actual} onChange={type} placeholder="0" />
      </label>

      {ready && <p className={`closing-diff ${diffClass(diff)}`} role="status">{diffLabel(diff, s.currency)}</p>}

      {ready && (
        <label className="closing-field">
          <span>ملاحظة (اختياري)</span>
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}

      {close.isError && !moved && <p className="err-text">{close.error.message}</p>}
      {moved ? (
        <div className="closing-warn">
          <b>تغيّرت الخزنة منذ كتبت المبلغ. راجع الأرقام قبل التأكيد.</b>
          <button className="btn btn-ghost" onClick={() => { setCounted(s.seen); close.reset(); }}>تمت المراجعة</button>
        </div>
      ) : (
        <button className="btn btn-primary closing-go" disabled={!ready || close.isPending} onClick={submit}>
          {ready && diff ? 'تأكيد التقفيل مع تسجيل الفرق' : 'تمام، تأكيد التقفيل'}
        </button>
      )}

      {!!fresh.length && (
        <details className="closing-moves">
          <summary>الحركات منذ آخر تقفيل ({fresh.length})</summary>
          <ClosingChanges list={fresh} />
        </details>
      )}
    </div>
  );
}
