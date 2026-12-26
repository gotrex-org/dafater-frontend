'use client';

import { Fragment, useMemo, useState } from 'react';
import { EGP, fmtDate, todayISO } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { normalizeAr } from '@/lib/arabicSearch';
import { Field, MoneyInput, PageTitle, SegmentedControl, Spinner } from '@/components/common';
import { LoadingPanel } from './LoadingPanel';
import { useAllTreasury } from '../../treasury/hooks';
import { useAddClearanceExpense, useClearanceAgents, useDeleteClearanceMovement } from '../../clearance/hooks';
import { useCreateDriverTrip, useUpdateDriverTrip } from '../../driver-trips/hooks';
import { useAddShippingExpense, useRemoveShippingExpense, useShippingGrid } from '../hooks';
import type { ShipKind, ShippingCell, ShippingGridRow } from '../dtos';

/**
 * صفحة «الشحن»: جدول العربيات، ولكل عربية أعمدة التكاليف. كل خانة تتسجّل في مكانها:
 *   ناولون ← رحلة في كشف السائقين · جمرك ← حساب مكتب التخليص
 *   تحميل/شفتنة/تطريد/مصاريف ← «مصروف شحن» من خزنة (نفس صرف النقدية ← شحن)
 * فالربح هنا = ربح العربية في كشفها وفي التقارير.
 */
type Col = 'freight' | 'customs' | 'loading' | 'shifting' | 'eviction' | 'other';
const COLS: { key: Col; label: string; kind?: ShipKind }[] = [
  { key: 'freight', label: 'ناولون' },
  { key: 'customs', label: 'جمرك' },
  { key: 'loading', label: 'تحميل', kind: 'LOADING' },
  { key: 'shifting', label: 'شفتنة', kind: 'SHIFTING' },
  { key: 'eviction', label: 'تطريد', kind: 'EVICTION' },
  { key: 'other', label: 'مصاريف', kind: 'OTHER' },
];
const WHERE: Record<Col, string> = {
  freight: 'يُسجَّل رحلةً في كشف السائقين',
  customs: 'يترحّل على حساب مكتب التخليص',
  loading: 'يخرج من الخزنة، أو يترحّل على حساب مصروفات التحميل',
  shifting: 'يخرج من الخزنة كمصروف شحن',
  eviction: 'يخرج من الخزنة كمصروف شحن',
  other: 'يخرج من الخزنة كمصروف شحن',
};

const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA'); };
const selectStyle = { width: '100%', padding: '11px 12px', border: '1.5px solid var(--line)', borderRadius: 10, background: '#fff' };
const plate = (r: ShippingGridRow) => [r.vehicleNo, r.trailerNo].filter(Boolean).join(' / ') || r.vehicleLabel || 'بدون رقم';

export function ShippingView() {
  const { can } = useAuth();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ row: string; col: Col } | null>(null);
  const [tab, setTab] = useState<'vehicles' | 'loading'>('vehicles');
  const { data, isLoading } = useShippingGrid(from, to);
  const editable = can('shipping');

  const rows = useMemo(() => {
    const words = normalizeAr(search).split(/\s+/).filter(Boolean);
    if (!words.length) return data ?? [];
    return (data ?? []).filter((r) => {
      const hay = normalizeAr([r.no, r.vehicleNo, r.trailerNo, r.vehicleLabel, r.driverName, r.clientName].filter(Boolean).join(' '));
      return words.every((w) => hay.includes(w));
    });
  }, [data, search]);

  const totals = useMemo(() => {
    const t = { revenue: 0, profit: 0, freight: 0, customs: 0, loading: 0, shifting: 0, eviction: 0, other: 0 };
    for (const r of rows) {
      t.revenue += r.revenue; t.profit += r.profit;
      for (const c of COLS) t[c.key] += r[c.key].total;
    }
    return t;
  }, [rows]);

  return (
    <div>
      <PageTitle
        title="الشحن"
        subtitle={tab === 'loading' ? 'رصيد التحميل على الحساب وسداده' : 'تكاليف كل عربية وربحها. اضغط على أي خانة لإضافة مبلغ أو حذفه'}
      />
      <div style={{ display: 'flex', marginBottom: 12 }}>
        <SegmentedControl
          options={[{ value: 'vehicles', label: 'العربيات' }, { value: 'loading', label: 'مصروفات التحميل' }]}
          value={tab}
          onChange={(v) => { setTab(v); setOpen(null); }}
        />
      </div>
      <div className="card" style={{ padding: 12, marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <Field label="من"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        {tab === 'vehicles' && (
          <div style={{ flex: '1 1 220px' }}>
          <Field label="بحث"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="رقم العربية أو السائق أو العميل أو الكشف" /></Field>
        </div>
        )}
      </div>

      {tab === 'loading' ? <LoadingPanel from={from} to={to} editable={editable} /> : isLoading ? <Spinner /> : !rows.length ? (
        <div className="empty">لا توجد عربيات في هذه الفترة</div>
      ) : (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>العربية</th>
                <th title="بنود الشحن على فاتورة العميل">إيراد الشحن</th>
                {COLS.map((c) => <th key={c.key} title={WHERE[c.key]}>{c.label}</th>)}
                <th>الربح</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const noFreight = !r.freight.lines.length;
                return (
                  <Fragment key={r.id}>
                    <tr style={noFreight ? { background: '#fffbeb' } : undefined}>
                      <td>
                        <b>{plate(r)}</b>
                        <div className="muted" style={{ fontSize: 12 }}>
                          كشف {r.no} · {fmtDate(r.date)}{r.driverName ? ` · ${r.driverName}` : ''} · {r.clientName}
                        </div>
                        {noFreight && <div style={{ fontSize: 12, color: '#b45309', fontWeight: 600 }}>بدون ناولون</div>}
                      </td>
                      <td className="num">{EGP(r.revenue)}</td>
                      {COLS.map((c) => {
                        const cell = r[c.key];
                        const active = open?.row === r.id && open.col === c.key;
                        return (
                          <td key={c.key}>
                            <button
                              type="button"
                              onClick={() => setOpen(active ? null : { row: r.id, col: c.key })}
                              title={`${c.label}: ${WHERE[c.key]}`}
                              style={{
                                width: '100%', minWidth: 84, textAlign: 'right', cursor: 'pointer', borderRadius: 8, padding: '6px 10px',
                                border: active ? '2px solid var(--accent, #0f766e)' : '1px solid var(--line)',
                                background: active ? '#f0fdfa' : '#fff', fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {cell.total ? EGP(cell.total) : <span className="muted">—</span>}
                              {cell.lines.length > 1 && <span className="muted" style={{ fontSize: 11 }}> ({cell.lines.length})</span>}
                            </button>
                          </td>
                        );
                      })}
                      <td className={`num ${r.profit >= 0 ? 'cre' : 'deb'}`}><b>{EGP(r.profit)}</b></td>
                    </tr>
                    {open?.row === r.id && (
                      <tr>
                        <td colSpan={COLS.length + 3} style={{ background: 'var(--line-soft, #f6f7f9)' }}>
                          <CellPanel row={r} col={open.col} editable={editable} onClose={() => setOpen(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr className="mf-total">
                <td><b>الإجمالي</b> <span className="muted" style={{ fontSize: 12 }}>({rows.length} عربية)</span></td>
                <td className="num"><b>{EGP(totals.revenue)}</b></td>
                {COLS.map((c) => <td key={c.key} className="num"><b>{EGP(totals[c.key])}</b></td>)}
                <td className={`num ${totals.profit >= 0 ? 'cre' : 'deb'}`}><b>{EGP(totals.profit)}</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {tab === 'vehicles' && <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>
        الربح = إيراد الشحن − (ناولون + جمرك + تحميل + شفتنة + تطريد + مصاريف). ناولون فاتورة البيع المربوطة بالعربية يظهر في «مصاريف»، ويتعدّل من الفاتورة.
      </div>}
    </div>
  );
}

/** تفاصيل خانة: المبالغ المسجّلة، وإضافة مبلغ في مكانه الصحيح. */
function CellPanel({ row, col, editable, onClose }: { row: ShippingGridRow; col: Col; editable: boolean; onClose: () => void }) {
  const meta = COLS.find((c) => c.key === col)!;
  const cell: ShippingCell = row[col];
  return (
    <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b>{meta.label} — {plate(row)}</b>
        <span className="muted" style={{ fontSize: 12.5 }}>{WHERE[col]}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>إغلاق</button>
      </div>
      {col === 'freight' ? <FreightEditor row={row} editable={editable} onDone={onClose} />
        : col === 'customs' ? <CustomsEditor row={row} cell={cell} editable={editable} />
        : <ExpenseEditor row={row} cell={cell} kind={meta.kind!} editable={editable} />}
    </div>
  );
}

function Err({ msg }: { msg: string }) {
  return msg ? <div className="deb" style={{ fontSize: 13, fontWeight: 600 }}>{msg}</div> : null;
}

/** ناولون = الإيجار المتفق عليه في رحلة كشف السائقين. رحلة واحدة: يتعدّل مبلغها، بدون رحلة: تتسجّل رحلة. */
function FreightEditor({ row, editable, onDone }: { row: ShippingGridRow; editable: boolean; onDone: () => void }) {
  const trips = row.freight.lines;
  const create = useCreateDriverTrip();
  const update = useUpdateDriverTrip();
  const [amount, setAmount] = useState(trips.length === 1 ? String(trips[0].amount || '') : '');
  const [driver, setDriver] = useState(row.driverName ?? '');
  const [err, setErr] = useState('');
  const busy = create.isPending || update.isPending;

  if (trips.length > 1) {
    return (
      <div style={{ fontSize: 13.5 }}>
        {trips.map((t) => <div key={t.id}>{t.driverName}: {EGP(t.amount)}</div>)}
        <div className="muted" style={{ marginTop: 6 }}>العربية عليها أكثر من رحلة. التعديل من «كشف السائقين».</div>
      </div>
    );
  }
  if (!editable) return <div style={{ fontSize: 13.5 }}>{trips[0] ? `${trips[0].driverName}: ${EGP(trips[0].amount)}` : 'لا توجد رحلة'}</div>;

  const save = () => {
    setErr('');
    const n = Number(amount);
    if (!(n >= 0) || amount === '') return setErr('اكتب الناولون');
    const done = { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') };
    if (trips[0]) return update.mutate({ id: trips[0].id, dto: { agreedFreight: n } }, done);
    if (!driver.trim()) return setErr('اكتب اسم السائق');
    create.mutate({
      manifestId: row.id, driverName: driver.trim(),
      vehicleNo: row.vehicleNo ?? undefined, trailerNo: row.trailerNo ?? undefined, vehicleLabel: row.vehicleLabel ?? undefined,
      clientName: row.clientName, departureDate: row.date.slice(0, 10), agreedFreight: n,
    }, done);
  };

  return (
    <div className="form-grid">
      {!trips[0] && <Field label="السائق"><input value={driver} onChange={(e) => setDriver(e.target.value)} /></Field>}
      {trips[0] && <Field label="السائق"><input value={trips[0].driverName ?? ''} disabled /></Field>}
      <Field label="الناولون المتفق عليه"><MoneyInput value={amount} onChange={setAmount} placeholder="0.00" /></Field>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>{busy ? '…' : trips[0] ? 'حفظ' : 'تسجيل الرحلة'}</button>
      </div>
      <div style={{ gridColumn: '1 / -1' }}><Err msg={err} /></div>
    </div>
  );
}

function LinesTable({ lines, who, onDelete, deleting }: {
  lines: ShippingCell['lines']; who: (l: ShippingCell['lines'][number]) => string;
  onDelete?: (id: string) => void; deleting?: string | null;
}) {
  if (!lines.length) return <div className="muted" style={{ fontSize: 13 }}>لا توجد مبالغ مسجّلة</div>;
  return (
    <table style={{ fontSize: 13.5 }}>
      <tbody>
        {lines.map((l) => (
          <tr key={l.id}>
            <td className="muted" style={{ width: 90 }}>{l.date ? fmtDate(l.date) : ''}</td>
            <td>{who(l)}</td>
            <td className="num" style={{ width: 110 }}>{EGP(l.amount)}</td>
            <td className="muted">{l.note ?? ''}</td>
            <td style={{ width: 70 }}>
              {onDelete && !l.readOnly && (
                <button type="button" className="btn btn-ghost btn-sm" disabled={deleting === l.id}
                  onClick={() => { if (confirm(`حذف ${EGP(l.amount)}؟`)) onDelete(l.id); }}>
                  {deleting === l.id ? '…' : 'حذف'}
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** جمرك وتخليص — يترحّل على حساب مكتب التخليص (أو المورد المربوط بالمكتب). */
function CustomsEditor({ row, cell, editable }: { row: ShippingGridRow; cell: ShippingCell; editable: boolean }) {
  const { can } = useAuth();
  const { data: agents } = useClearanceAgents();
  const add = useAddClearanceExpense();
  const del = useDeleteClearanceMovement();
  const [agentId, setAgentId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const list = agents ?? [];

  const save = () => {
    setErr('');
    if (!agentId) return setErr('اختر مكتب التخليص');
    if (!(Number(amount) > 0)) return setErr('اكتب المبلغ');
    add.mutate(
      { manifestId: row.id, agentId, date, amount: Number(amount), note: note.trim() || undefined },
      { onSuccess: () => { setAmount(''); setNote(''); }, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <>
      <LinesTable
        lines={cell.lines}
        who={(l) => l.office?.name ?? ''}
        onDelete={can('clearance.delete') ? (id) => del.mutate(id, { onError: (e: any) => setErr(e?.message || 'تعذر الحذف') }) : undefined}
        deleting={del.isPending ? (del.variables as string) : null}
      />
      {editable && (
        list.length ? (
          <div className="form-grid">
            <Field label="مكتب التخليص">
              <select value={agentId} onChange={(e) => setAgentId(e.target.value)} style={selectStyle}>
                <option value="">اختر المكتب</option>
                {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <Field label="المبلغ"><MoneyInput value={amount} onChange={setAmount} placeholder="0.00" /></Field>
            <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="البيان (اختياري)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={add.isPending}>{add.isPending ? '…' : '+ إضافة جمرك'}</button>
            </div>
          </div>
        ) : <div className="muted" style={{ fontSize: 13 }}>لا توجد مكاتب تخليص. أضف مكتباً من صفحة «مكاتب التخليص» أولاً.</div>
      )}
      <Err msg={err} />
    </>
  );
}

const ON_ACCOUNT = '__loading_account__';

/** تحميل/شفتنة/تطريد/مصاريف — مصروف شحن يخرج من خزنة بالجنيه. */
function ExpenseEditor({ row, cell, kind, editable }: { row: ShippingGridRow; cell: ShippingCell; kind: ShipKind; editable: boolean }) {
  const { data: treasury } = useAllTreasury();
  const add = useAddShippingExpense();
  const del = useRemoveShippingExpense();
  const [treasuryId, setTreasuryId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const egp = (treasury?.data ?? []).filter((t) => t.currency === 'EGP');
  // التحميل ممكن يترحّل على حساب «مصروفات التحميل» بدل الخزنة، ويتسدّد بعدين.
  const onAccount = kind === 'LOADING' && treasuryId === ON_ACCOUNT;

  const save = () => {
    setErr('');
    if (!(Number(amount) > 0)) return setErr('اكتب المبلغ');
    if (!treasuryId) return setErr('اختر الخزنة التي يخرج منها المبلغ');
    add.mutate(
      { id: row.id, dto: { shipKind: kind, amount: Number(amount), date, ...(onAccount ? { onAccount: true } : { treasuryId }), note: note.trim() || undefined } },
      { onSuccess: () => { setAmount(''); setNote(''); }, onError: (e: any) => setErr(e?.message || 'تعذر الحفظ') },
    );
  };

  return (
    <>
      <LinesTable
        lines={cell.lines}
        who={(l) => (l.readOnly ? `${l.category} (من الفاتورة)` : l.treasury ?? '')}
        onDelete={editable ? (id) => del.mutate(id, { onError: (e: any) => setErr(e?.message || 'تعذر الحذف') }) : undefined}
        deleting={del.isPending ? (del.variables as string) : null}
      />
      {editable && (
        <div className="form-grid">
          <Field label="المبلغ"><MoneyInput value={amount} onChange={setAmount} placeholder="0.00" /></Field>
          <Field label="الخزنة">
            <select value={treasuryId} onChange={(e) => setTreasuryId(e.target.value)} style={selectStyle}>
              <option value="">اختر الخزنة</option>
              {kind === 'LOADING' && <option value={ON_ACCOUNT}>على حساب مصروفات التحميل (يُسدَّد لاحقاً)</option>}
              {egp.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="البيان (اختياري)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={add.isPending}>{add.isPending ? '…' : '+ إضافة'}</button>
          </div>
        </div>
      )}
      <Err msg={err} />
    </>
  );
}
