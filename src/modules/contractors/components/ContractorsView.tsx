'use client';

import { useState } from 'react';
import { EGP, QTY, fmtDate, todayISO } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { PageTitle, MoneyInput, Spinner, SearchInput, EmptyState } from '@/components/common';
import { useAllTreasury } from '../../treasury/hooks';
import {
  useAddContractorTrip, useContractorStatement, useContractors, useCreateContractor, useDeleteContractor,
  useDeleteContractorPayment, useDeleteContractorTrip, useLoadable, usePayContractor, useUpdateContractor,
} from '../hooks';
import type { ContractorRow, LoadableLine } from '../dtos';

const inputStyle = { padding: '8px 10px', border: '1.5px solid var(--line)', borderRadius: 10, fontSize: 13 } as const;

// أول يوم في الشهر الحالي بصيغة YYYY-MM-DD (توقيت محلي)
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

/**
 * النوالين الداخلية — مقاولين النقل.
 *   الصفحة الخارجية: كل مقاول وله أو عليه.
 *   صفحة المقاول: الاسم، والرصيد تحته، وبار «إضافة نقلة» (اسم العربية بالبضاعة، الحمولة
 *   بالكراتين، الناولون اللي بيتضاف له)، والدفعات من الخزنة بتتخصم من رصيده.
 */
export function ContractorsView() {
  const { can } = useAuth();
  const { data, isLoading } = useContractors();
  const create = useCreateContractor();
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');

  if (openId) return <ContractorPage id={openId} onBack={() => setOpenId(null)} />;

  const list = data ?? [];
  const total = list.reduce((s, c) => s + c.due, 0);

  const save = () => {
    setErr('');
    if (!name.trim()) return setErr('اكتب اسم المقاول');
    create.mutate({ name: name.trim(), phone: phone.trim() || undefined }, {
      onSuccess: () => { setName(''); setPhone(''); setAdding(false); },
      onError: (e: any) => setErr(e?.message || 'تعذر الحفظ'),
    });
  };

  return (
    <>
      <PageTitle title="النوالين الداخلية" subtitle="مقاولو النقل الداخلي: ناولون كل عربية يُضاف له، والدفعات تُخصم من رصيده" />

      <div className="toolbar">
        {can('contractors.edit') && (
          <button className="btn btn-primary btn-sm" onClick={() => setAdding((a) => !a)}>{adding ? '× إلغاء' : '+ مقاول'}</button>
        )}
        {!!list.length && <span style={{ marginInlineStart: 'auto', fontSize: 13 }}>الإجمالي: <DueText due={total} size={14} /></span>}
      </div>

      {adding && (
        <div className="card" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input placeholder="اسم المقاول" value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 160 }} autoFocus />
          <input placeholder="التليفون (اختياري)" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ ...inputStyle, maxWidth: 170 }} />
          <button className="btn btn-primary btn-sm" onClick={save} disabled={create.isPending}>حفظ</button>
          {err && <span className="err-text">{err}</span>}
        </div>
      )}

      {isLoading ? <Spinner /> : !list.length ? (
        <div className="card" style={{ padding: 16 }}>
          <b>لا يوجد مقاولون حتى الآن.</b>
          {can('contractors.edit') && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>أضف مقاولاً من زر «+ مقاول».</div>}
        </div>
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead><tr><th>المقاول</th><th className="num">عدد النقلات</th><th className="num">له / عليه</th></tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => setOpenId(c.id)}>
                  <td>
                    <b>{c.name}</b>
                    {c.phone && <span className="muted num" style={{ fontSize: 12, marginInlineStart: 8 }}>{c.phone}</span>}
                  </td>
                  <td className="num muted">{c.trips}</td>
                  <td className="num"><DueText due={c.due} size={14} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ContractorPage({ id, onBack }: { id: string; onBack: () => void }) {
  const { can } = useAuth();
  const [from, setFrom] = useState(startOfMonthISO());
  const [to, setTo] = useState('');
  const [form, setForm] = useState<'trip' | 'pay' | 'edit' | null>(null);
  const { data, isLoading } = useContractorStatement(id, { from: from || undefined, to: to || undefined });
  const delTrip = useDeleteContractorTrip();
  const delPay = useDeleteContractorPayment();
  const delContractor = useDeleteContractor();
  const [err, setErr] = useState('');

  const toggle = (k: 'trip' | 'pay' | 'edit') => setForm(form === k ? null : k);

  const removeRow = (r: ContractorRow) => {
    setErr('');
    const onError = (e: any) => setErr(e?.message || 'تعذر الحذف');
    if (r.contractorTrip) {
      if (window.confirm(`حذف نقلة «${r.contractorTrip.name}»؟ سيُخصم ناولونها من رصيد المقاول.`)) delTrip.mutate(r.contractorTrip.id, { onError });
    } else if (window.confirm(`حذف الدفعة ${EGP(r.debit)}؟ سيرجع المبلغ للخزنة.`)) {
      delPay.mutate(r.id, { onError });
    }
  };

  if (isLoading || !data) {
    return <><button className="btn btn-ghost btn-sm" onClick={onBack}>→ رجوع للمقاولين</button><Spinner /></>;
  }

  const tripCount = data.totals.trips;

  return (
    <>
      <button className="btn btn-ghost btn-sm no-print" onClick={onBack}>→ رجوع للمقاولين</button>

      {/* الرصيد هو الرقم الظاهر؛ عدد النقلات وإجمالي النوالين بخط صغير تحته */}
      <div style={{ margin: '10px 0 12px' }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>
          {data.contractor.name}
          {data.contractor.phone && <span className="muted num" style={{ fontSize: 12, fontWeight: 400, marginInlineStart: 8 }}>{data.contractor.phone}</span>}
        </h2>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
          <span style={{ fontSize: 17, fontWeight: 700 }}>الرصيد</span>
          <DueText due={data.due} size={28} />
        </div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
          عدد النقلات: <span className="num">{tripCount}</span>
          <span style={{ margin: '0 8px' }}>·</span>
          إجمالي النوالين: <span className="num">{EGP(data.totals.freight)}</span>
          {(from || to) && <span> (الفترة المحددة)</span>}
        </div>
        <div className="no-print" style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          {can('contractors.pay') && (
            <button className="btn btn-primary btn-sm" onClick={() => toggle('pay')}>{form === 'pay' ? '× إلغاء' : '+ دفعة للمقاول'}</button>
          )}
          {can('contractors.edit') && (
            <button className="btn btn-ghost btn-sm" onClick={() => toggle('edit')}>{form === 'edit' ? '× إلغاء' : 'تعديل البيانات'}</button>
          )}
        </div>
      </div>

      {form === 'pay' && <PayForm contractorId={id} onDone={() => setForm(null)} />}
      {form === 'edit' && (
        <EditForm
          contractorId={id}
          name={data.contractor.name}
          phone={data.contractor.phone ?? ''}
          canDelete={!data.rows.length && !from && !to}
          onDelete={() => {
            if (!window.confirm(`حذف المقاول ${data.contractor.name}؟`)) return;
            delContractor.mutate(id, { onSuccess: onBack, onError: (e: any) => setErr(e?.message || 'تعذر الحذف') });
          }}
          onDone={() => setForm(null)}
        />
      )}
      {err && <div className="err-text" style={{ marginBottom: 8 }}>{err}</div>}

      {/* بار إضافة نقلة فوق جدول النقلات مباشرة */}
      <div className="toolbar no-print" style={{ flexWrap: 'wrap' }}>
        {can('contractors.edit') && (
          <button className="btn btn-primary btn-sm" onClick={() => toggle('trip')}>{form === 'trip' ? '× إلغاء' : '+ إضافة نقلة'}</button>
        )}
        <span style={{ fontSize: 13, marginInlineStart: 'auto' }}>من</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={inputStyle} />
        <span style={{ fontSize: 13 }}>إلى</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
        {(from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(''); setTo(''); }}>كل الفترة</button>}
      </div>
      {form === 'trip' && <TripForm contractorId={id} onDone={() => setForm(null)} />}

      {!data.rows.length ? (
        <div className="card" style={{ padding: 16 }} >
          <span className="muted">{from || to ? 'لا توجد حركات في هذه الفترة' : 'لا توجد نقلات أو دفعات لهذا المقاول'}</span>
        </div>
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th><th>العربية / البيان</th><th className="num">الحمولة (كرتونة)</th>
                <th className="num">ناولون الكرتونة</th><th className="num">له (ناولون)</th>
                <th className="num">عليه (دفعة)</th><th className="num">الرصيد</th><th className="no-print"></th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => {
                const trip = r.contractorTrip;
                const canDel = trip ? can('contractors.edit') : can('contractors.pay');
                return (
                  <tr key={r.id}>
                    <td className="muted">{fmtDate(r.date)}</td>
                    <td>
                      {trip ? <b>{trip.name}</b> : <span>دفعة{r.treasury ? ` من ${r.treasury.name}` : ''}</span>}
                      {trip?.loads.map((l, i) => (
                        <div key={i} className="muted" style={{ fontSize: 'var(--f115)' }}>
                          {l.product?.name ?? 'صنف محذوف'} · <span className="num">{QTY(l.qty)}</span> كرتونة
                          {l.invoice ? <> · فاتورة شراء <span className="num">#{l.invoice.no}</span></> : ' · فاتورة محذوفة'}
                          {' · '}<span className="num">{EGP(l.amount)}</span>
                        </div>
                      ))}
                      {(trip ? trip.note : r.note) && <div className="muted" style={{ fontSize: 'var(--f115)' }}>{trip ? trip.note : r.note}</div>}
                    </td>
                    <td className="num">{trip ? QTY(trip.cartons) : '—'}</td>
                    <td className="num muted">{trip && trip.cartons > 0 ? EGP(trip.amount / trip.cartons) : '—'}</td>
                    <td className="num cre">{r.credit ? EGP(r.credit) : '—'}</td>
                    <td className="num deb">{r.debit ? EGP(r.debit) : '—'}</td>
                    <td className="num"><DueText due={r.balance} size={13} /></td>
                    <td className="no-print">
                      {canDel && <button className="btn btn-ghost btn-sm" onClick={() => removeRow(r)}>حذف</button>}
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

type PickedLoad = LoadableLine & { cartons: string };

/**
 * بار إضافة نقلة: اسم العربية والناولون، والحمولة بنفس شكل «اختيار الأصناف» في التصفية —
 * اسم الصنف مع فلتر تواريخ، وتحته كل فواتير الشراء اللي فيها الصنف. تعليم السطر = الفاتورة
 * كلها (المتاح منها)، أو تكتب عدد كراتين أقل. اللي اتحمّل قبل كده بيظهر «محمّل» ومايتختارش.
 */
function TripForm({ contractorId, onDone }: { contractorId: string; onDone: () => void }) {
  const add = useAddContractorTrip();
  const [date, setDate] = useState(todayISO());
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [picked, setPicked] = useState<Record<string, PickedLoad>>({});
  const [err, setErr] = useState('');
  const q = search.trim();
  const { data, isLoading, isFetching } = useLoadable(q, from || undefined, to || undefined);

  const rows = data ?? [];
  const key = (r: { invoiceId: string; productId: string }) => `${r.invoiceId}:${r.productId}`;
  const chosen = Object.values(picked);
  const cartons = chosen.reduce((s, p) => s + (Number(p.cartons) || 0), 0);
  const perCarton = cartons > 0 && Number(amount) > 0 ? Number(amount) / cartons : 0;
  const free = rows.filter((r) => r.remaining > 0);
  const allChecked = free.length > 0 && free.every((r) => picked[key(r)]);
  const totalQty = rows.reduce((s, r) => s + r.qty, 0);

  const toggle = (r: LoadableLine, on: boolean) => setPicked((p) => {
    const next = { ...p };
    if (on) next[key(r)] = { ...r, cartons: String(r.remaining) };
    else delete next[key(r)];
    return next;
  });
  const toggleAll = () => free.forEach((r) => toggle(r, !allChecked));
  const setCartons = (k: string, v: string) => setPicked((p) => ({ ...p, [k]: { ...p[k], cartons: v } }));

  const save = () => {
    setErr('');
    if (!name.trim()) return setErr('اكتب اسم العربية');
    if (!(Number(amount) > 0)) return setErr('اكتب ناولون العربية');
    if (!chosen.length) return setErr('حدد حمولة العربية من فواتير الشراء');
    const bad = chosen.find((p) => !(Number(p.cartons) > 0) || Number(p.cartons) > p.remaining);
    if (bad) return setErr(`كراتين ${bad.productName} (فاتورة #${bad.invoiceNo}) يجب أن تكون بين 1 و${QTY(bad.remaining)}`);
    add.mutate(
      {
        id: contractorId,
        dto: { date, name: name.trim(), amount: Number(amount), loads: chosen.map((p) => ({ invoiceId: p.invoiceId, productId: p.productId, qty: Number(p.cartons) })) },
      },
      { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <div className="card no-print" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
        <input placeholder="اسم العربية (مسمى البضاعة)" value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 180 }} autoFocus />
        <MoneyInput value={amount} onChange={setAmount} placeholder="ناولون العربية" style={{ ...inputStyle, maxWidth: 150 }} />
      </div>

      <div style={{ marginTop: 12, fontWeight: 700, fontSize: 13 }}>الحمولة</div>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
        <SearchInput value={search} onChange={setSearch} placeholder="اسم الصنف" />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          من <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          إلى <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      {!q ? (
        <EmptyState text="اكتب اسم الصنف لعرض فواتير الشراء التي فيها هذا الصنف" />
      ) : isLoading || (isFetching && !rows.length) ? <Spinner /> : !rows.length ? (
        <EmptyState text="لا توجد مشتريات بهذا الصنف في الفترة المحددة" />
      ) : (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  {free.length > 0 && <input type="checkbox" checked={allChecked} onChange={toggleAll} title="تحديد الكل" />}
                </th>
                <th>الصنف</th><th>المستند</th><th>التاريخ</th><th>المورد</th><th>سجّلها</th>
                <th className="num">الكمية</th><th className="num">المتاح</th><th className="num">الكراتين على العربية</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const k = key(r);
                const p = picked[k];
                return (
                  <tr key={k} style={p ? { background: 'var(--accent-soft)' } : r.remaining <= 0 ? { opacity: 0.55 } : undefined}>
                    <td>
                      {r.remaining <= 0
                        ? <span className="pill">محمّل</span>
                        : <input type="checkbox" checked={!!p} onChange={(e) => toggle(r, e.target.checked)} />}
                    </td>
                    <td><b>{r.productName}</b></td>
                    <td className="num">فاتورة شراء #{r.invoiceNo}</td>
                    <td>{fmtDate(r.date)}</td>
                    <td>{r.supplierName || '—'}</td>
                    <td className="muted" style={{ fontSize: 12 }}>{r.buyer || '—'}</td>
                    <td className="num">{QTY(r.qty)}</td>
                    <td className="num">{r.remaining > 0 ? QTY(r.remaining) : '—'}</td>
                    <td className="num">
                      {p ? (
                        <MoneyInput value={p.cartons} onChange={(v) => setCartons(k, v)} style={{ ...inputStyle, width: 90, padding: '5px 8px' }} />
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={6}>{rows.length} مستند</th>
                <th className="num">{QTY(totalQty)}</th>
                <th colSpan={2}></th>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* المختار من كل عمليات البحث — البحث عن صنف تاني مابيشيلش اللي اتحدد قبله */}
      {!!chosen.length && (
        <div style={{ marginTop: 10, padding: '8px 10px', background: 'var(--bg2)', borderRadius: 8, fontSize: 13 }}>
          {chosen.map((p) => (
            <div key={key(p)} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '2px 0' }}>
              <span style={{ flex: 1 }}>
                <b>{p.productName}</b> · فاتورة شراء <span className="num">#{p.invoiceNo}</span> · <span className="num">{QTY(Number(p.cartons) || 0)}</span> كرتونة
              </span>
              {perCarton > 0 && <span className="muted num">{EGP(perCarton * (Number(p.cartons) || 0))}</span>}
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(p, false)}>×</button>
            </div>
          ))}
          <div className="muted" style={{ marginTop: 4 }}>
            الإجمالي <span className="num">{QTY(cartons)}</span> كرتونة
            {perCarton > 0 && <> · الكرتونة بـ <span className="num">{EGP(perCarton)}</span></>}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={add.isPending}>حفظ النقلة</button>
        {err && <span className="err-text">{err}</span>}
      </div>
    </div>
  );
}

function PayForm({ contractorId, onDone }: { contractorId: string; onDone: () => void }) {
  const pay = usePayContractor();
  const { data: treasury } = useAllTreasury();
  const egp = (treasury?.data ?? []).filter((t: any) => (t.currency ?? 'EGP') === 'EGP');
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
      { id: contractorId, dto: { date, amount: Number(amount), treasuryId, note: note.trim() || undefined } },
      { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <div className="card no-print" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
      <MoneyInput value={amount} onChange={setAmount} placeholder="المبلغ" style={{ ...inputStyle, maxWidth: 150 }} />
      <select value={treasuryId} onChange={(e) => setTreasuryId(e.target.value)} style={{ ...inputStyle, background: '#fff' }}>
        <option value="">اختر الخزنة…</option>
        {egp.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <input placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
      <button className="btn btn-primary btn-sm" onClick={save} disabled={pay.isPending}>حفظ الدفعة</button>
      {err && <span className="err-text">{err}</span>}
    </div>
  );
}

function EditForm({ contractorId, name: n0, phone: p0, canDelete, onDelete, onDone }: {
  contractorId: string; name: string; phone: string; canDelete: boolean; onDelete: () => void; onDone: () => void;
}) {
  const update = useUpdateContractor();
  const [name, setName] = useState(n0);
  const [phone, setPhone] = useState(p0);
  const [err, setErr] = useState('');

  const save = () => {
    setErr('');
    if (!name.trim()) return setErr('اكتب اسم المقاول');
    update.mutate({ id: contractorId, dto: { name: name.trim(), phone: phone.trim() } }, {
      onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ'),
    });
  };

  return (
    <div className="card no-print" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input placeholder="اسم المقاول" value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
      <input placeholder="التليفون" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ ...inputStyle, maxWidth: 170 }} />
      <button className="btn btn-primary btn-sm" onClick={save} disabled={update.isPending}>حفظ</button>
      {canDelete && <button className="btn btn-danger btn-sm" onClick={onDelete}>حذف المقاول</button>}
      {err && <span className="err-text">{err}</span>}
    </div>
  );
}
