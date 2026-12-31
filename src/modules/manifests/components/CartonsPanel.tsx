'use client';

import { useState } from 'react';
import { EGP, QTY, fmtDate, todayISO } from '@/lib/format';
import { MoneyInput, Spinner } from '@/components/common';
import { PartyCombobox } from '../../invoices/components/PartyCombobox';
import { useAllParties } from '../../parties/hooks';
import { useAllTreasury } from '../../treasury/hooks';
import { useCartonsStatement, useRemoveCartonsTopup, useTopupCartons } from '../hooks';
import type { CartonsRow } from '../dtos';

/**
 * تاب «الكراتين»: رصيد الشفتنة. يزيد بما اتدفع ثمن كراتين (من خزنة، أو عميل/مورد دفع لمورد
 * الكراتين مباشرة)، وتُخصم منه شفتنة كل عربية من كشفها.
 */
const inputStyle = { padding: '8px 10px', border: '1.5px solid var(--line)', borderRadius: 10, fontSize: 13 } as const;

function startOfMonthISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
const signed = (n: number) => (n < -0.005 ? `−${EGP(Math.abs(n))}` : EGP(Math.abs(n)));

export function CartonsPanel({ editable }: { editable: boolean }) {
  const [from, setFrom] = useState(startOfMonthISO());
  const [to, setTo] = useState('');
  const [adding, setAdding] = useState(false);
  const { data, isLoading, error } = useCartonsStatement(from || undefined, to || undefined);
  const remove = useRemoveCartonsTopup();
  const [err, setErr] = useState('');

  if (error) return <div className="err-text">تعذر تحميل رصيد الكراتين</div>;
  if (isLoading || !data) return <Spinner />;

  const removeRow = (r: CartonsRow) => {
    setErr('');
    const back = r.payer ? `سيُخصم المبلغ من حساب ${r.payer} أيضاً.` : 'سيرجع المبلغ للخزنة.';
    if (window.confirm(`حذف رصيد ${EGP(r.added || r.used)}؟ ${back}`)) remove.mutate(r.id, { onError: (e: any) => setErr(e?.message || 'تعذر الحذف') });
  };

  return (
    <>
      <div style={{ margin: '4px 0 12px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>رصيد الكراتين</span>
          <span className={`num ${data.balance < -0.005 ? 'deb' : 'cre'}`} style={{ fontSize: 28, fontWeight: 800 }}>{signed(data.balance)}</span>
          {data.balance > 0 && data.price > 0 && (
            <span className="muted" style={{ fontSize: 13 }}>يكفي {QTY(Math.floor(data.balance / data.price))} كرتونة بسعر {EGP(data.price)}</span>
          )}
        </div>
        {data.balance < -0.005 && <div className="deb" style={{ fontSize: 13, fontWeight: 600 }}>المستخدم أكبر من الرصيد المسجّل</div>}
        {editable && (
          <div className="no-print" style={{ marginTop: 10 }}>
            <button className="btn btn-primary btn-sm" onClick={() => setAdding((a) => !a)}>{adding ? '× إلغاء' : '+ تسجيل رصيد'}</button>
          </div>
        )}
      </div>

      {editable && adding && <TopupForm onDone={() => setAdding(false)} />}
      {err && <div className="err-text" style={{ marginBottom: 8 }}>{err}</div>}

      <div className="toolbar no-print" style={{ flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, marginInlineStart: 'auto' }}>من</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
        <span style={{ fontSize: 13 }}>إلى</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
        {(from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(''); setTo(''); }}>كل الفترة</button>}
      </div>

      {!data.rows.length ? (
        <div className="card" style={{ padding: 16 }}><span className="muted">{from || to ? 'لا توجد حركات في هذه الفترة' : 'لا يوجد رصيد كراتين حتى الآن'}</span></div>
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th><th>البيان</th><th className="num">الكراتين</th><th className="num">سعر الكرتونة</th>
                <th className="num">إضافة</th><th className="num">خصم</th><th className="num">الرصيد</th><th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {Math.abs(data.opening) > 0.005 && (
                <tr><td /><td className="muted">رصيد سابق</td><td /><td /><td /><td /><td className="num">{signed(data.opening)}</td><td className="no-print" /></tr>
              )}
              {data.rows.map((r) => {
                const m = r.kind === 'SHIFTING' ? r.manifest : null;
                return (
                  <tr key={r.id}>
                    <td className="muted">{fmtDate(r.date)}</td>
                    <td>
                      {m ? (
                        <>
                          <b>{[m.vehicleNo, m.trailerNo].filter(Boolean).join(' / ') || m.vehicleLabel || 'بدون رقم'}</b>
                          <div className="muted" style={{ fontSize: 'var(--f115)' }}>كشف <span className="num">{m.no}</span> · {m.clientName}</div>
                        </>
                      ) : r.kind === 'TOPUP'
                        ? <span>{r.payer ? `دفعها ${r.payer} لمورد الكراتين` : r.added ? `رصيد من ${r.treasury ?? 'خزنة'}` : `استرداد إلى ${r.treasury ?? 'خزنة'}`}</span>
                        : <span>{r.type}</span>}
                      {!m && r.note && <div className="muted" style={{ fontSize: 'var(--f115)' }}>{r.note}</div>}
                    </td>
                    <td className="num">{m ? QTY(m.shiftCartons) : '—'}</td>
                    <td className="num">{m ? EGP(m.shiftPrice ?? 0) : '—'}</td>
                    <td className="num cre">{r.added ? EGP(r.added) : '—'}</td>
                    <td className="num deb">{r.used ? EGP(r.used) : '—'}</td>
                    <td className={`num ${r.balance < -0.005 ? 'deb' : ''}`}>{signed(r.balance)}</td>
                    <td className="no-print">{editable && r.kind === 'TOPUP' && <button className="btn btn-ghost btn-sm" onClick={() => removeRow(r)} disabled={remove.isPending}>حذف</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>شفتنة العربيات تُسجَّل وتُعدَّل من كشف العربية.</div>
    </>
  );
}

type Source = 'treasury' | 'CLIENT' | 'SUPPLIER';

function TopupForm({ onDone }: { onDone: () => void }) {
  const topup = useTopupCartons();
  const { data: treasury } = useAllTreasury();
  const { data: clients } = useAllParties('CLIENT');
  const { data: suppliers } = useAllParties('SUPPLIER');
  const [source, setSource] = useState<Source>('treasury');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [treasuryId, setTreasuryId] = useState('');
  const [partyId, setPartyId] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const egp = (treasury?.data ?? []).filter((t) => t.currency === 'EGP');
  const parties = ((source === 'CLIENT' ? clients : suppliers)?.data ?? []).filter((p) => p.currency !== 'USD');

  const save = () => {
    setErr('');
    if (!(Number(amount) > 0)) return setErr('اكتب المبلغ');
    if (source === 'treasury' && !treasuryId) return setErr('اختر الخزنة');
    if (source !== 'treasury' && !partyId) return setErr(source === 'CLIENT' ? 'اختر العميل' : 'اختر المورد');
    topup.mutate(
      { date, amount: Number(amount), ...(source === 'treasury' ? { treasuryId } : { partyId }), note: note.trim() || undefined },
      { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <div className="card no-print" style={{ marginBottom: 12, padding: 12, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 13 }}>الدفع من</span>
        {([['treasury', 'الخزنة'], ['CLIENT', 'عميل'], ['SUPPLIER', 'مورد']] as [Source, string][]).map(([k, label]) => (
          <button key={k} type="button" className={`btn btn-sm ${source === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setSource(k); setPartyId(''); }}>{label}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
        <MoneyInput value={amount} onChange={setAmount} placeholder="المبلغ" style={{ ...inputStyle, maxWidth: 150 }} />
        {source === 'treasury' ? (
          <select value={treasuryId} onChange={(e) => setTreasuryId(e.target.value)} style={{ ...inputStyle, background: '#fff' }}>
            <option value="">اختر الخزنة…</option>
            {egp.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        ) : (
          <div style={{ minWidth: 220 }}><PartyCombobox key={source} parties={parties} value={partyId} onChange={(id) => setPartyId(id)} role={source} /></div>
        )}
        <input placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
        <button className="btn btn-primary btn-sm" onClick={save} disabled={topup.isPending}>{topup.isPending ? '…' : 'حفظ الرصيد'}</button>
      </div>
      <div className="muted" style={{ fontSize: 12.5 }}>
        {source === 'treasury' ? 'المبلغ يخرج من الخزنة ويزيد رصيد الكراتين.' : `${source === 'CLIENT' ? 'العميل' : 'المورد'} دفع لمورد الكراتين مباشرة: المبلغ يُسجَّل له في حسابه ويزيد رصيد الكراتين، بدون خزنة.`}
      </div>
      {err && <span className="err-text">{err}</span>}
    </div>
  );
}
