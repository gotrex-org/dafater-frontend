'use client';

import { useState } from 'react';
import { EGP, fmtDate, todayISO } from '@/lib/format';
import { Field, MoneyInput, Spinner } from '@/components/common';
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

/** الرصيد بصيغة كشف الحساب: موجب = له (مستحق للتحميل)، سالب = عليه (مسدّد زيادة). */
function BalanceText({ value, big }: { value: number; big?: boolean }) {
  if (Math.abs(value) < 0.005) return <span className="num">0</span>;
  const owed = value > 0;
  return (
    <span className={`num ${owed ? 'cre' : 'deb'}`} style={big ? { fontSize: 26, fontWeight: 800 } : { fontWeight: 700 }}>
      {EGP(Math.abs(value))} <span style={{ fontSize: big ? 16 : 12 }}>{owed ? 'له' : 'عليه'}</span>
    </span>
  );
}

export function LoadingPanel({ from, to, editable }: { from: string; to: string; editable: boolean }) {
  const { data, isLoading } = useLoadingStatement(from, to);
  const removePay = useRemoveLoadingPayment();
  const removeLoad = useRemoveShippingExpense();
  const [err, setErr] = useState('');
  const [paying, setPaying] = useState(false);

  if (isLoading || !data) return <Spinner />;

  const del = (r: LoadingRow) => {
    if (!confirm(`حذف ${EGP(r.credit || r.debit)}؟`)) return;
    setErr('');
    const m = r.kind === 'PAYMENT' ? removePay : removeLoad;
    m.mutate(r.id, { onError: (e: any) => setErr(e?.message || 'تعذر الحذف') });
  };
  const deleting = (removePay.isPending ? removePay.variables : removeLoad.isPending ? removeLoad.variables : null) as string | null;
  const vehicles = data.rows.filter((r) => r.kind === 'LOADING').length;
  const cols = editable ? 7 : 6;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ padding: 18, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="muted" style={{ fontSize: 13 }}>{data.account.name} — الرصيد الحالي</div>
          <BalanceText value={data.balance} big />
        </div>
        <div style={{ display: 'flex', gap: 22, fontSize: 13.5, flexWrap: 'wrap' }}>
          <div><span className="muted">تحميل الفترة</span><br /><b className="num cre">{EGP(data.loaded)}</b> <span className="muted">({vehicles} عربية)</span></div>
          <div><span className="muted">المسدّد في الفترة</span><br /><b className="num deb">{EGP(data.paid)}</b></div>
        </div>
        {editable && (
          <button type="button" className={`btn btn-sm ${paying ? 'btn-ghost' : 'btn-primary'}`} onClick={() => setPaying((v) => !v)}>
            {paying ? 'إغلاق' : '+ سداد'}
          </button>
        )}
      </div>

      {editable && paying && <PayForm balance={data.balance} onDone={() => setPaying(false)} />}

      <div className="card ledger-sheet">
        <div className="tbl-wrap">
          <table className="lg-tbl">
            <thead>
              <tr>
                <th>التاريخ</th><th>النوع</th><th>العربية / البيان</th><th>مدين (عليه)</th><th>دائن (له)</th><th>الرصيد</th>
                {editable && <th />}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td />
                <td colSpan={4}><b>رصيد سابق</b></td>
                <td><BalanceText value={data.opening} /></td>
                {editable && <td />}
              </tr>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {fmtDate(r.date)}
                    {r.manifest && <span className="muted" style={{ fontSize: 11, display: 'block' }}>كشف {r.manifest.no}</span>}
                  </td>
                  <td>{r.kind === 'LOADING' ? 'تحميل عربية' : r.kind === 'PAYMENT' ? 'سداد' : r.type}</td>
                  <td style={{ fontWeight: 600 }}>
                    {r.manifest ? (
                      <>
                        {plate(r.manifest)} <span className="muted" style={{ fontWeight: 400 }}>· {r.manifest.clientName}</span>
                      </>
                    ) : r.kind === 'PAYMENT' && r.treasury ? `من خزنة ${r.treasury}` : null}
                    {r.note && <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{r.note}</div>}
                  </td>
                  <td className="num deb">{r.debit ? EGP(r.debit) : ''}</td>
                  <td className="num cre">{r.credit ? EGP(r.credit) : ''}</td>
                  <td><BalanceText value={r.balance} /></td>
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
              {!data.rows.length && <tr><td colSpan={cols} className="empty">لا توجد عربيات عليها تحميل في هذه الفترة</td></tr>}
              <tr className="mf-total">
                <td colSpan={3} style={{ fontWeight: 800 }}>الإجمالي</td>
                <td className="num deb">{EGP(data.paid)}</td>
                <td className="num cre">{EGP(data.loaded)}</td>
                <td><BalanceText value={data.closing} /></td>
                {editable && <td />}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      {err && <div className="deb" style={{ fontSize: 13, fontWeight: 600 }}>{err}</div>}
      <div className="muted" style={{ fontSize: 12.5 }}>
        كل عربية تم اختيار «نعم» لها في رسالة «إضافة تحميل؟» تظهر هنا بمبلغها (له). السداد من الخزنة يظهر عليه،
        ولا يُحسب مصروفاً مرة ثانية. يمكن السداد أيضاً من «صرف وتوريد النقدية» ← الجهة «مصروفات التحميل».
      </div>
    </div>
  );
}

function PayForm({ balance, onDone }: { balance: number; onDone: () => void }) {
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
      { onSuccess: () => { setAmount(''); setNote(''); onDone(); }, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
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
