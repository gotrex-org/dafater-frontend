'use client';

import { useState } from 'react';
import { EGP, fmtDate, todayISO } from '@/lib/format';
import { Field, MoneyInput, Spinner, StatCard, StatsGrid } from '@/components/common';
import { useAllTreasury } from '../../treasury/hooks';
import { useLoadingStatement, usePayLoading, useRemoveLoadingPayment, useRemoveShippingExpense } from '../hooks';
import type { LoadingRow } from '../dtos';

/**
 * تاب «مصروفات التحميل»: حساب واحد. تحميل كل عربية (من رسالة «إضافة تحميل» أو من خانة «تحميل»
 * على الحساب) يزيد الرصيد، والسداد من الخزنة (هنا أو من صرف النقدية) يقلّله.
 */
const selectStyle = { width: '100%', padding: '11px 12px', border: '1.5px solid var(--line)', borderRadius: 10, background: '#fff' };
const plate = (m: NonNullable<LoadingRow['manifest']>) =>
  [m.vehicleNo, m.trailerNo].filter(Boolean).join(' / ') || m.vehicleLabel || 'بدون رقم';

export function LoadingPanel({ from, to, editable }: { from: string; to: string; editable: boolean }) {
  const { data, isLoading } = useLoadingStatement(from, to);
  const removePay = useRemoveLoadingPayment();
  const removeLoad = useRemoveShippingExpense();
  const [err, setErr] = useState('');

  if (isLoading || !data) return <Spinner />;

  const del = (r: LoadingRow) => {
    if (!confirm(`حذف ${EGP(r.credit || r.debit)}؟`)) return;
    setErr('');
    const m = r.kind === 'PAYMENT' ? removePay : removeLoad;
    m.mutate(r.id, { onError: (e: any) => setErr(e?.message || 'تعذر الحذف') });
  };
  const deleting = (removePay.isPending ? removePay.variables : removeLoad.isPending ? removeLoad.variables : null) as string | null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <StatsGrid>
        <StatCard label="تحميل الفترة" value={EGP(data.loaded)} variant="gold" />
        <StatCard label="المسدّد في الفترة" value={EGP(data.paid)} variant="blue" />
        <StatCard label="الرصيد المتبقي للسداد" value={EGP(data.balance)} variant={data.balance > 0.005 ? 'debit' : 'accent'} />
      </StatsGrid>

      {editable && <PayForm balance={data.balance} />}

      {!data.rows.length && Math.abs(data.opening) < 0.005 ? (
        <div className="empty">لا توجد حركات في هذه الفترة</div>
      ) : (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>الحركة</th>
                <th>العربية</th>
                <th>تحميل</th>
                <th>سداد</th>
                <th>الرصيد</th>
                <th>البيان</th>
                {editable && <th />}
              </tr>
            </thead>
            <tbody>
              {Math.abs(data.opening) >= 0.005 && (
                <tr>
                  <td />
                  <td colSpan={4}><b>رصيد سابق</b></td>
                  <td className="num"><b>{EGP(data.opening)}</b></td>
                  <td colSpan={editable ? 2 : 1} />
                </tr>
              )}
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.kind === 'LOADING' ? 'تحميل' : r.kind === 'PAYMENT' ? `سداد${r.treasury ? ` من ${r.treasury}` : ''}` : r.type}</td>
                  <td>
                    {r.manifest ? (
                      <>
                        <b>{plate(r.manifest)}</b>
                        <div className="muted" style={{ fontSize: 12 }}>كشف {r.manifest.no} · {r.manifest.clientName}</div>
                      </>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td className="num">{r.credit ? EGP(r.credit) : ''}</td>
                  <td className="num">{r.debit ? EGP(r.debit) : ''}</td>
                  <td className="num"><b>{EGP(r.balance)}</b></td>
                  <td className="muted">{r.note ?? ''}</td>
                  {editable && (
                    <td style={{ width: 70 }}>
                      {r.kind !== 'OTHER' && (
                        <button type="button" className="btn btn-ghost btn-sm" disabled={deleting === r.id} onClick={() => del(r)}>
                          {deleting === r.id ? '…' : 'حذف'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              <tr className="mf-total">
                <td colSpan={3}><b>إجمالي الفترة</b></td>
                <td className="num"><b>{EGP(data.loaded)}</b></td>
                <td className="num"><b>{EGP(data.paid)}</b></td>
                <td className="num"><b>{EGP(data.closing)}</b></td>
                <td colSpan={editable ? 2 : 1} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {err && <div className="deb" style={{ fontSize: 13, fontWeight: 600 }}>{err}</div>}
      <div className="muted" style={{ fontSize: 12.5 }}>
        التحميل يدخل تكاليف العربية وربحها وقت تسجيله، والسداد يقلّل الرصيد فقط ولا يُحسب مصروفاً مرة ثانية.
        يمكن السداد أيضاً من «صرف وتوريد النقدية» ← الجهة «مصروفات التحميل».
      </div>
    </div>
  );
}

function PayForm({ balance }: { balance: number }) {
  const { data: treasury } = useAllTreasury();
  const pay = usePayLoading();
  const [amount, setAmount] = useState('');
  const [treasuryId, setTreasuryId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const egp = (treasury?.data ?? []).filter((t) => t.currency === 'EGP');

  const save = () => {
    setErr('');
    if (!(Number(amount) > 0)) return setErr('اكتب المبلغ');
    if (!treasuryId) return setErr('اختر الخزنة التي يخرج منها المبلغ');
    pay.mutate(
      { amount: Number(amount), treasuryId, date, note: note.trim() || undefined },
      { onSuccess: () => { setAmount(''); setNote(''); }, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <b style={{ display: 'block', marginBottom: 8 }}>سداد من الرصيد</b>
      <div className="form-grid">
        <Field label="المبلغ"><MoneyInput value={amount} onChange={setAmount} placeholder={balance > 0 ? String(Math.round(balance * 100) / 100) : '0.00'} /></Field>
        <Field label="الخزنة">
          <select value={treasuryId} onChange={(e) => setTreasuryId(e.target.value)} style={selectStyle}>
            <option value="">اختر الخزنة</option>
            {egp.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="البيان (اختياري)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={pay.isPending}>{pay.isPending ? '…' : 'سداد'}</button>
        </div>
      </div>
      {err && <div className="deb" style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>{err}</div>}
    </div>
  );
}
