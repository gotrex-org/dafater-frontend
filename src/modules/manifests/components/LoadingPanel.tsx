'use client';

import { useState } from 'react';
import { EGP, QTY, fmtDate, todayISO } from '@/lib/format';
import { MoneyInput, Spinner } from '@/components/common';
import { useAllTreasury } from '../../treasury/hooks';
import { useLoadingStatement, usePayLoading, useRemoveLoadingPayment, useRemoveShippingExpense } from '../hooks';
import type { LoadingRow } from '../dtos';

/**
 * تاب «العمالة» بنفس شكل حساب المقاول في النوالين الداخلية: الرصيد (له أو عليه) فوق،
 * وتحته تحميل وشفتنة العربيات من كشوفاتها، والسداد من الخزنة.
 */
const inputStyle = { padding: '8px 10px', border: '1.5px solid var(--line)', borderRadius: 10, fontSize: 13 } as const;
const plate = (m: NonNullable<LoadingRow['manifest']>) =>
  [m.vehicleNo, m.trailerNo].filter(Boolean).join(' / ') || m.vehicleLabel || 'بدون رقم';

function startOfMonthISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** الرصيد بالكلام: موجب = له، سالب = عليه. */
function DueText({ due, size = 15 }: { due: number; size?: number }) {
  if (Math.abs(due) < 0.005) return <span className="muted" style={{ fontSize: size }}>لا يوجد رصيد</span>;
  return (
    <span className={due > 0 ? 'cre' : 'deb'} style={{ fontSize: size, fontWeight: 800 }}>
      {due > 0 ? 'له' : 'عليه'} <span className="num">{EGP(Math.abs(due))}</span>
    </span>
  );
}

export function LoadingPanel({ editable }: { editable: boolean }) {
  const [from, setFrom] = useState(startOfMonthISO());
  const [to, setTo] = useState('');
  const [paying, setPaying] = useState(false);
  const { data, isLoading } = useLoadingStatement(from || undefined, to || undefined);
  const removePay = useRemoveLoadingPayment();
  const removeLoad = useRemoveShippingExpense();
  const [err, setErr] = useState('');

  if (isLoading || !data) return <Spinner />;

  const removeRow = (r: LoadingRow) => {
    setErr('');
    const onError = (e: any) => setErr(e?.message || 'تعذر الحذف');
    if (r.kind === 'PAYMENT') {
      if (window.confirm(`حذف السداد ${EGP(r.debit)}؟ سيرجع المبلغ للخزنة.`)) removePay.mutate(r.id, { onError });
    } else if (window.confirm(`حذف تحميل العربية ${EGP(r.credit)}؟ سيُخصم من الرصيد ومن تكاليف العربية.`)) {
      removeLoad.mutate(r.id, { onError });
    }
  };

  return (
    <>
      <div style={{ margin: '4px 0 12px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>الرصيد</span>
          <DueText due={data.balance} size={28} />
        </div>
        {editable && (
          <div className="no-print" style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary btn-sm" onClick={() => setPaying((p) => !p)}>{paying ? '× إلغاء' : '+ سداد'}</button>
          </div>
        )}
      </div>

      {editable && paying && <PayForm onDone={() => setPaying(false)} />}
      {err && <div className="err-text" style={{ marginBottom: 8 }}>{err}</div>}

      <div className="toolbar no-print" style={{ flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, marginInlineStart: 'auto' }}>من</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
        <span style={{ fontSize: 13 }}>إلى</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
        {(from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(''); setTo(''); }}>كل الفترة</button>}
      </div>

      {!data.rows.length ? (
        <div className="card" style={{ padding: 16 }}>
          <span className="muted">{from || to ? 'لا توجد حركات في هذه الفترة' : 'لا توجد عمالة على عربيات حتى الآن'}</span>
        </div>
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th><th>العربية / البيان</th><th>النوع</th><th className="num">الكراتين</th>
                <th className="num">له</th><th className="num">عليه (سداد)</th><th className="num">الرصيد</th>
                <th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => {
                const m = r.manifest;
                const cartons = !m ? 0 : r.kind === 'SHIFTING' ? m.shiftCartons : m.items.reduce((s, it) => s + (it.qty || 0), 0);
                return (
                  <tr key={r.id}>
                    <td className="muted">{fmtDate(r.date)}</td>
                    <td>
                      {m ? (
                        <>
                          <b>{plate(m)}</b>
                          <div className="muted" style={{ fontSize: 'var(--f115)' }}>كشف <span className="num">{m.no}</span> · {m.clientName}</div>
                          {r.kind === 'LOADING' && m.items.map((it, i) => (
                            <div key={i} className="muted" style={{ fontSize: 'var(--f115)' }}>{it.name} · <span className="num">{QTY(it.qty)}</span> كرتونة</div>
                          ))}
                        </>
                      ) : r.kind === 'PAYMENT' ? <span>سداد{r.treasury ? ` من ${r.treasury}` : ''}</span>
                        : r.kind === 'LOADING' ? <span>تحميل (كشف محذوف)</span> : <span>{r.type}</span>}
                      {r.note && <div className="muted" style={{ fontSize: 'var(--f115)' }}>{r.note}</div>}
                    </td>
                    <td>{r.kind === 'LOADING' ? 'تحميل' : r.kind === 'SHIFTING' ? 'شفتنة' : r.kind === 'PAYMENT' ? 'سداد' : '—'}</td>
                    <td className="num">{m ? QTY(cartons) : '—'}</td>
                    <td className="num cre">{r.credit ? EGP(r.credit) : '—'}</td>
                    <td className="num deb">{r.debit ? EGP(r.debit) : '—'}</td>
                    <td className="num"><DueText due={r.balance} size={13} /></td>
                    <td className="no-print">
                      {editable && r.kind !== 'OTHER' && !r.auto && <button className="btn btn-ghost btn-sm" onClick={() => removeRow(r)}>حذف</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function PayForm({ onDone }: { onDone: () => void }) {
  const pay = usePayLoading();
  const { data: treasury } = useAllTreasury();
  const egp = (treasury?.data ?? []).filter((t) => t.currency === 'EGP');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [treasuryId, setTreasuryId] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');

  const save = () => {
    setErr('');
    if (!(Number(amount) > 0)) return setErr('اكتب المبلغ');
    if (!treasuryId) return setErr('اختر الخزنة');
    pay.mutate(
      { date, amount: Number(amount), treasuryId, note: note.trim() || undefined },
      { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <div className="card no-print" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
      <MoneyInput value={amount} onChange={setAmount} placeholder="المبلغ" style={{ ...inputStyle, maxWidth: 150 }} />
      <select value={treasuryId} onChange={(e) => setTreasuryId(e.target.value)} style={{ ...inputStyle, background: '#fff' }}>
        <option value="">اختر الخزنة…</option>
        {egp.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <input placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
      <button className="btn btn-primary btn-sm" onClick={save} disabled={pay.isPending}>حفظ السداد</button>
      {err && <span className="err-text">{err}</span>}
    </div>
  );
}
