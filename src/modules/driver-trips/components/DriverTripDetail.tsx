'use client';

import { useState, type ReactNode } from 'react';
import { EGP, fmtDate, todayISO } from '@/lib/format';
import { Field, Combobox, MoneyInput, PlateInput, parsePlate, buildPlate, Spinner, withCurrent } from '@/components/common';
import { PartyCombobox } from '../../invoices/components/PartyCombobox';
import { useAllParties } from '../../parties/hooks';
import { useAllTreasury } from '../../treasury/hooks';
import { useConfig } from '../../config/hooks';
import { useAddPayment, useDeletePayment, useDriverTrip, useLinkTripInvoice, useSetArrival, useTripInvoiceCandidates, useUpdateDriverTrip, useUpdateWeightDiff } from '../hooks';
import { useManifests, useVehicleShipping } from '../../manifests/hooks';
import { useDrivers } from '../../drivers/hooks';
import { RecordOpener } from '../../records/RecordOpener';
import type { DriverTrip } from '../dtos';

// Fallbacks only — actual values come from useConfig() (إعدادات رحلات السائقين)
// and are what the backend actually computes with.
const DELAY_THRESHOLD = 8;
const DELAY_RATE = 1200;

function daysBetween(from: string, to: string) {
  return Math.ceil(
    (new Date(to).getTime() - new Date(from).getTime()) / (1000 * 60 * 60 * 24),
  );
}

interface Props {
  trip: DriverTrip;
  onBack: () => void;
}

export function DriverTripDetail({ trip, onBack }: Props) {
  const addPayment      = useAddPayment();
  const deletePayment   = useDeletePayment();
  const setArrival      = useSetArrival();
  const updateTrip      = useUpdateDriverTrip();

  // ربط الرحلة بكشف عربية. بنعرض كشوفات نفس العميل اللي عربيتها من عندنا بس —
  // كشف عربية مكتب العميل مالوش رحلة سائق (والباك إند بيرفضه كمان).
  const [linking, setLinking] = useState(false);
  const [linkErr, setLinkErr] = useState('');
  const { data: manifestsPage } = useManifests({ search: trip.clientName, pageSize: 100 });
  const linkableManifests = (manifestsPage?.data ?? []).filter(
    (m) => m.vehicleSource === 'OURS' && m.clientName === trip.clientName,
  );
  const updateWeightDiff = useUpdateWeightDiff();
  const { data: parties } = useAllParties('CLIENT');
  const { data: suppliersPage } = useAllParties('SUPPLIER');
  const egpSuppliers = (suppliersPage?.data ?? []).filter((s) => s.currency !== 'USD');
  const { data: treasury } = useAllTreasury();
  const { data: config } = useConfig();
  const allTreasury = treasury?.data ?? [];
  const allClients = withCurrent(parties?.data ?? [], [trip.party]);
  const graceDays = config?.delayGraceDays ?? DELAY_THRESHOLD;
  const feeRate = config?.delayFeePerDay ?? DELAY_RATE;

  // ─── Edit form state ──────────────────────────────────────────────────────
  const [showEdit, setShowEdit]       = useState(false);
  const [editName, setEditName]       = useState(trip.driverName);
  const [editPartyId, setEditPartyId] = useState(trip.party?.id ?? '');
  const [editClientName, setEditClientName] = useState(trip.clientName);

  const vehParsed = parsePlate(trip.vehicleNo);
  const trlParsed = parsePlate(trip.trailerNo);
  const [editVehLabel, setEditVehLabel]   = useState(trip.vehicleLabel ?? '');
  const [editVehL, setEditVehL]           = useState(vehParsed.letters);
  const [editVehNums, setEditVehNums]     = useState(vehParsed.numbers);
  const [editTrlL, setEditTrlL]           = useState(trlParsed.letters);
  const [editTrlNums, setEditTrlNums]     = useState(trlParsed.numbers);
  const [editDep, setEditDep]             = useState(trip.departureDate.slice(0, 10));
  const [editFreight, setEditFreight]     = useState(String(trip.agreedFreight));
  const [editNote, setEditNote]           = useState(trip.note ?? '');
  const [editErr, setEditErr]             = useState('');

  const openEdit = () => {
    setEditName(trip.driverName);
    setEditPartyId(trip.party?.id ?? '');
    setEditClientName(trip.clientName);
    setEditVehLabel(trip.vehicleLabel ?? '');
    const v = parsePlate(trip.vehicleNo); setEditVehL(v.letters); setEditVehNums(v.numbers);
    const t = parsePlate(trip.trailerNo); setEditTrlL(t.letters); setEditTrlNums(t.numbers);
    setEditDep(trip.departureDate.slice(0, 10));
    setEditFreight(String(trip.agreedFreight));
    setEditNote(trip.note ?? '');
    setEditErr('');
    setShowEdit(true);
  };

  const saveEdit = () => {
    setEditErr('');
    if (!editName.trim()) return setEditErr('اكتب اسم السائق');
    if (!editFreight || Number(editFreight) <= 0) return setEditErr('اكتب الناولون المتفق عليه');
    const selClient = allClients.find((c) => c.id === editPartyId);
    updateTrip.mutate(
      {
        id: trip.id,
        dto: {
          driverName:   editName.trim(),
          partyId:      editPartyId || undefined,
          clientName:   selClient?.name ?? editClientName,
          vehicleLabel: editVehLabel.trim(),
          vehicleNo:    buildPlate(editVehL, editVehNums),
          trailerNo:    buildPlate(editTrlL, editTrlNums),
          departureDate: editDep,
          agreedFreight: Number(editFreight),
          note:          editNote.trim() || undefined,
        },
      },
      {
        onSuccess: () => setShowEdit(false),
        onError: (e: any) => setEditErr(e.message),
      },
    );
  };

  // ─── Payment / arrival state ──────────────────────────────────────────────
  const [payDate, setPayDate] = useState(todayISO());
  const [payAmt, setPayAmt] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payErr, setPayErr] = useState('');
  const [showPayForm, setShowPayForm] = useState(false);

  const [arrivalDate, setArrivalDate] = useState(todayISO());
  const [arrWeightDiff, setArrWeightDiff] = useState('');
  const [showArrival, setShowArrival] = useState(false);
  const [arrErr, setArrErr] = useState('');

  const [showEditWD, setShowEditWD] = useState(false);
  const [editWDAmount, setEditWDAmount] = useState('');
  const [editWDErr, setEditWDErr] = useState('');

  const freightPaid = trip.payments.filter((p) => p.paymentType === 'freight').reduce((s, p) => s + p.amount, 0);
  const delayPaid   = trip.payments.filter((p) => p.paymentType === 'delay').reduce((s, p) => s + p.amount, 0);
  const advancePaid = trip.payments.filter((p) => p.paymentType === 'advance').reduce((s, p) => s + p.amount, 0);
  const wdPaid      = trip.payments.filter((p) => p.paymentType === 'weightDiff').reduce((s, p) => s + p.amount, 0);
  const remaining   = Math.max(0, trip.agreedFreight - freightPaid);

  const isClosed        = !!trip.arrivalDate;
  const days            = isClosed ? daysBetween(trip.departureDate, trip.arrivalDate!) : null;
  const delayFee        = trip.delayFee ?? 0;
  const weightDiffTotal = trip.weightDiffAmount ?? 0;
  const delayDays       = days !== null ? Math.max(0, days - graceDays) : 0;
  // السلفة بتتخصم من رصيد العطلات زي دفعة العطلة. الصافي ممكن يبقى سالب (سلفة مقدمة → السائق مدين).
  const delayNet        = delayFee - delayPaid - advancePaid;
  const remainingDelay  = Math.max(0, delayNet);
  const advanceOver     = Math.max(0, -delayNet); // سلفة زيادة عن رصيد العطلات (على السائق)
  const remainingWD     = Math.max(0, weightDiffTotal - wdPaid);

  // Live preview of the entered arrivalDate (used both for the initial "تسجيل
  // الوصول" flow and when correcting an already-closed trip's arrival date).
  const previewDays = daysBetween(trip.departureDate, arrivalDate);
  const previewDelay = Math.max(0, previewDays - graceDays);
  const previewFee = previewDelay * feeRate;

  const [payType, setPayType] = useState<'freight' | 'delay' | 'weightDiff' | 'advance'>('freight');
  const [payTreasuryId, setPayTreasuryId] = useState('');
  // ناولون السائق: من خزنة أو على حساب مورد
  const [paySource, setPaySource] = useState<'treasury' | 'supplier'>('treasury');
  const [paySupplierId, setPaySupplierId] = useState('');
  const onSupplier = payType === 'freight' && paySource === 'supplier';

  const savePayment = () => {
    setPayErr('');
    if (!Number(payAmt) || Number(payAmt) <= 0) return setPayErr('اكتب المبلغ');
    if (onSupplier && !paySupplierId) return setPayErr('اختر المورد');
    if (!onSupplier && !payTreasuryId) return setPayErr('اختر الخزنة التي يخرج منها المبلغ');
    addPayment.mutate(
      { id: trip.id, dto: { date: payDate, amount: Number(payAmt), note: payNote || undefined, paymentType: payType, ...(onSupplier ? { supplierId: paySupplierId } : { treasuryId: payTreasuryId || undefined }) } },
      {
        onSuccess: () => { setPayAmt(''); setPayNote(''); setPayTreasuryId(''); setPaySupplierId(''); setPaySource('treasury'); setShowPayForm(false); },
        onError: (e: any) => setPayErr(e.message),
      },
    );
  };

  const saveArrival = () => {
    setArrErr('');
    if (!arrivalDate) return setArrErr('اختر تاريخ الوصول');
    if (new Date(arrivalDate) < new Date(trip.departureDate)) return setArrErr('تاريخ الوصول قبل الطلوع!');
    const wd = Number(arrWeightDiff) || 0;
    const parts: string[] = [];
    if (previewDelay > 0) parts.push(`عطلة ${previewDelay} يوم = ${EGP(previewFee)}`);
    if (wd > 0) parts.push(`فرق وزن ${EGP(wd)}`);
    const hasParty = !!trip.party;
    const partyNote = hasParty ? ` على حساب ${trip.party!.name}` : ' (لا يوجد حساب مرتبط — لن يُرحَّل)';
    const verb = isClosed ? 'سيتم تعديل' : 'سيتم ترحيل';
    const msg = parts.length > 0
      ? `${verb}: ${parts.join(' + ')}${partyNote}. تأكيد؟`
      : `${isClosed ? 'تعديل تاريخ الوصول' : 'تسجيل وصول'} — ${previewDays} يوم. تأكيد؟`;
    if (!window.confirm(msg)) return;
    setArrival.mutate(
      // explicit 0 (not `wd || undefined`) so correcting a trip's weight-diff
      // down to zero actually clears it instead of falling back to the old value
      { id: trip.id, arrivalDate, weightDiffAmount: wd },
      { onSuccess: () => { setShowArrival(false); setArrWeightDiff(''); }, onError: (e: any) => setArrErr(e.message) },
    );
  };

  // ─── الشكل المبسّط: السائق ← البيانات والربط والوصول ← الناولون ← العطلة ──
  const [openRec, setOpenRec] = useState<{ entity: string; uid: string } | null>(null);
  const [pickingInvoice, setPickingInvoice] = useState(false);
  const [formAt, setFormAt] = useState<'freight' | 'delay' | 'wd'>('freight');
  const { data: driversPage } = useDrivers();
  const { data: shipping } = useVehicleShipping(trip.manifest?.uid ?? null);
  const driver = (driversPage?.data ?? []).find((d) => d.name.trim() === trip.driverName.trim());
  const phone = [driver?.phone, driver?.phone2].filter(Boolean).join(' — ');
  const customsTotal = shipping?.vehicleSource === 'OURS' ? shipping.customs.total : 0;
  const doc = trip.invoice ? { entity: 'invoices', uid: trip.invoice.id, label: `فاتورة ${trip.invoice.no}` }
    : trip.deal ? { entity: 'deals', uid: trip.deal.id, label: `بيع خارجي ${trip.deal.no}` } : null;

  if (openRec) return <RecordOpener entity={openRec.entity} uid={openRec.uid} onClose={() => setOpenRec(null)} />;

  const daysSoFar = daysBetween(trip.departureDate, todayISO());
  const freightPays = trip.payments.filter((p) => p.paymentType === 'freight' || p.paymentType === 'tea');
  const delayPays = trip.payments.filter((p) => p.paymentType === 'delay' || p.paymentType === 'advance');
  const wdPays = trip.payments.filter((p) => p.paymentType === 'weightDiff');
  const showDelay = isClosed || delayPays.length > 0;
  const totalRemaining = remaining + remainingDelay + remainingWD - advanceOver;

  const openPay = (t: typeof payType, at: typeof formAt) => { setPayType(t); setFormAt(at); setPayErr(''); setShowPayForm(true); };
  const startArrival = () => {
    setArrivalDate(isClosed ? trip.arrivalDate!.slice(0, 10) : todayISO());
    // تعديل تاريخ وصول رحلة مقفولة لازم يحافظ على فرق الوزن المسجّل
    setArrWeightDiff(weightDiffTotal > 0 ? String(weightDiffTotal) : '');
    setArrErr('');
    setShowArrival(true);
  };

  const typeLabel: Record<string, string> = { freight: 'ناولون', delay: 'عطلة', tea: 'شاي', weightDiff: 'فرق وزن', advance: 'سلفة' };
  // ─── نفس شكل كشف السائق: كارت بيانات بخانتين جنب بعض، وتحته جداول الدفعات ──
  const delBtn = (p: DriverTrip['payments'][number]) => (
    <button
      className="tp-x" aria-label="حذف الدفعة" disabled={deletePayment.isPending}
      onClick={() => { if (window.confirm('حذف هذه الدفعة؟')) deletePayment.mutate({ tripId: trip.id, payId: p.id }); }}
    >×</button>
  );
  /** جدول دفعات قسم: التاريخ · النوع · ملاحظة · المبلغ، وتحته سطور الإجمالي. */
  const payTable = (pays: DriverTrip['payments'], totals: [string, number, boolean?][]) => (
    <div className="tbl-wrap tp-frame">
      <table>
        <thead>
          <tr>
            <th style={{ width: 110 }}>التاريخ</th>
            <th style={{ width: 120 }}>النوع</th>
            <th>البيان</th>
            <th className="num" style={{ width: 140 }}>المبلغ</th>
            <th className="no-print" style={{ width: 36 }} />
          </tr>
        </thead>
        <tbody>
          {pays.map((p) => (
            <tr key={p.id}>
              <td className="num">{fmtDate(p.date)}</td>
              <td>{typeLabel[p.paymentType] ?? 'دفعة'}</td>
              <td>
                {p.paymentType === 'tea' && <span className="muted">لا يُخصم من الناولون </span>}
                {p.paymentType === 'advance' && <span className="muted">تُخصم من العطلة </span>}
                {p.note}
              </td>
              <td className="num">{EGP(p.amount)}</td>
              <td className="no-print">{delBtn(p)}</td>
            </tr>
          ))}
          {pays.length === 0 && <tr><td colSpan={5} className="empty">لا توجد دفعات بعد</td></tr>}
          {totals.map(([label, value, colored]) => (
            <tr key={label} className="mf-total">
              <td colSpan={3}><b>{label}</b></td>
              <td className="num">
                <b style={colored ? { color: value > 0 ? 'var(--debit)' : 'var(--credit)' } : undefined}>{EGP(value)}</b>
              </td>
              <td className="no-print" />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const secTitle = (t: string, sub?: ReactNode) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '18px 0 8px' }}>
      <b style={{ fontSize: 15 }}>{t}</b>
      {sub && <span className="muted" style={{ fontSize: 13 }}>{sub}</span>}
    </div>
  );
  const actions = (children: ReactNode) => (
    <div className="no-print" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8 }}>{children}</div>
  );

  const payForm = showPayForm && (
    <div className="tp-form no-print">
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <Field label="التاريخ"><input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} style={{ maxWidth: 160 }} /></Field>
        <Field label="النوع">
          <select value={payType} onChange={(e) => setPayType(e.target.value as any)} style={{ minWidth: 110 }}>
            <option value="freight">ناولون</option>
            {delayFee > 0 && <option value="delay">عطلة</option>}
            <option value="advance">سلفة</option>
            {weightDiffTotal > 0 && <option value="weightDiff">فرق وزن</option>}
          </select>
        </Field>
        <Field label="المبلغ (ج.م)"><MoneyInput value={payAmt} onChange={setPayAmt} placeholder="0.00" style={{ maxWidth: 130 }} /></Field>
        {payType === 'freight' && (
          <Field label="الدفع">
            <select value={paySource} onChange={(e) => setPaySource(e.target.value as 'treasury' | 'supplier')} style={{ minWidth: 120 }}>
              <option value="treasury">من خزنة</option>
              <option value="supplier">على حساب مورد</option>
            </select>
          </Field>
        )}
        {onSupplier
          ? <Field label="المورد"><Combobox options={egpSuppliers} value={paySupplierId} onChange={setPaySupplierId} placeholder="اختر المورد…" /></Field>
          : <Field label="الخزنة"><Combobox options={allTreasury} value={payTreasuryId} onChange={setPayTreasuryId} placeholder="اختر الخزنة…" /></Field>}
        <Field label="ملاحظة"><input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="اختياري…" style={{ maxWidth: 180 }} /></Field>
      </div>
      {payErr && <div className="err-text" style={{ marginTop: 6 }}>{payErr}</div>}
      <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}>
        <button className="btn btn-primary btn-sm" onClick={savePayment} disabled={addPayment.isPending}>{addPayment.isPending ? '...' : 'حفظ الدفعة'}</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { setShowPayForm(false); setPayErr(''); }}>إلغاء</button>
      </div>
    </div>
  );

  // خانة في كارت البيانات: الاسم والقيمة، خانتين جنب بعض زي «بيانات السائق»
  const infoRow = (label: string, value: ReactNode) => (
    <div key={label} className="mf-info"><span className="mf-info-l">{label}</span><span className="mf-info-v">{value}</span></div>
  );

  return (
    <>
      <div className="toolbar no-print">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>→ رجوع</button>
        {!showEdit && <button className="btn btn-ghost btn-sm" onClick={openEdit}>تعديل</button>}
        <button className="btn btn-primary btn-sm sp" onClick={() => window.print()}>🖨 طباعة</button>
      </div>

      <div className="card" style={{ padding: 16, marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15 }}>بيانات الرحلة</b>
          <span className="pill">{trip.trulyClosed ? 'مكتملة' : isClosed ? 'وصل' : 'في الطريق'}</span>
        </div>

        {showEdit ? (
          <div className="no-print">
            <b style={{ fontSize: 14, display: 'block', marginBottom: 12 }}>تعديل بيانات الرحلة</b>
            <div className="form-grid">
              <Field label="اسم السائق"><input value={editName} onChange={(e) => setEditName(e.target.value)} /></Field>
              <Field label="العميل (حساب)">
                <PartyCombobox parties={allClients} value={editPartyId} onChange={(id, p) => { setEditPartyId(id); setEditClientName(p?.name ?? allClients.find((c) => c.id === id)?.name ?? editClientName); }} role="CLIENT" />
              </Field>
              <Field label="مسمّى العربية"><input value={editVehLabel} onChange={(e) => setEditVehLabel(e.target.value)} placeholder="عربية الزيتون / عربية ديدي" /></Field>
              <Field label="رقم العربية">
                <PlateInput letters={editVehL} numbers={editVehNums} onLettersChange={setEditVehL} onNumbersChange={setEditVehNums} numRef={{ current: null } as any} />
              </Field>
              <Field label="رقم المقطورة">
                <PlateInput letters={editTrlL} numbers={editTrlNums} onLettersChange={setEditTrlL} onNumbersChange={setEditTrlNums} numRef={{ current: null } as any} />
              </Field>
              <Field label="تاريخ الطلوع"><input type="date" value={editDep} onChange={(e) => setEditDep(e.target.value)} /></Field>
              <Field label="الناولون المتفق عليه (ج.م)"><MoneyInput value={editFreight} onChange={setEditFreight} placeholder="0.00" /></Field>
              <Field label="ملاحظة" full><input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="اختياري…" /></Field>
            </div>
            {editErr && <div className="err-text" style={{ marginTop: 8 }}>{editErr}</div>}
            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <button className="btn btn-primary btn-sm" onClick={saveEdit} disabled={updateTrip.isPending}>{updateTrip.isPending ? '...' : 'حفظ التعديلات'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowEdit(false); setEditErr(''); }}>إلغاء</button>
            </div>
          </div>
        ) : (
          <>
            {/* بيانات الرحلة بنفس كارت «بيانات السائق» في كشف السائق */}
            <div className="mf-grid" style={{ marginTop: 0 }}>
                {infoRow('اسم السائق', trip.driverName)}
                {driver?.nationalId && infoRow('الرقم القومي', driver.nationalId)}
                {phone && infoRow('رقم الهاتف', phone)}
                {infoRow('اسم العميل', trip.clientName)}
                {trip.vehicleLabel && infoRow('مسمّى العربية', trip.vehicleLabel)}
                {infoRow('رقم العربية', trip.vehicleNo || '—')}
                {trip.trailerNo && infoRow('رقم المقطورة', trip.trailerNo)}
                {infoRow('كشف العربية', (
                  <span style={{ display: 'inline-flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    {trip.manifest
                      ? <button className="tp-doc" onClick={() => setOpenRec({ entity: 'manifests', uid: trip.manifest!.uid })}>#{trip.manifest.no}</button>
                      : <span className="mt-status st-unlinked" style={{ fontSize: 'var(--f11)' }}>غير مربوط</span>}
                    <button className="tp-small no-print" onClick={() => { setLinking((v) => !v); setLinkErr(''); }}>{linking ? 'إلغاء' : trip.manifest ? 'تغيير' : 'ربط'}</button>
                  </span>
                ))}
                {infoRow('الفاتورة', (
                  <span style={{ display: 'inline-flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    {doc
                      ? <button className="tp-doc" onClick={() => setOpenRec({ entity: doc.entity, uid: doc.uid })}>{doc.label}</button>
                      : <span className="mt-status st-unlinked" style={{ fontSize: 'var(--f11)' }}>غير مربوطة</span>}
                    <button className="tp-small no-print" onClick={() => setPickingInvoice((v) => !v)}>{pickingInvoice ? 'إلغاء' : doc ? 'تغيير' : 'ربط'}</button>
                  </span>
                ))}
                {customsTotal > 0 && infoRow('الجمرك', (
                  <>
                    <span className="num">{EGP(customsTotal)}</span>
                    <span className="muted" style={{ fontWeight: 400 }}> · {[...new Set(shipping!.customs.lines.map((l) => l.office?.name).filter(Boolean))].join('، ')}</span>
                  </>
                ))}
                {infoRow('تاريخ الطلوع', fmtDate(trip.departureDate))}
                {infoRow('الوصول', (
                  <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {isClosed
                      ? <span>{fmtDate(trip.arrivalDate!)} · {days} يوم</span>
                      : <span style={{ color: 'var(--debit)' }}>في الطريق {daysSoFar} يوم</span>}
                    {(!isClosed || showArrival) ? (
                      <span className="no-print" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="date" aria-label="تاريخ الوصول"
                          value={arrivalDate}
                          onChange={(e) => setArrivalDate(e.target.value)}
                          style={{ padding: '4px 8px', border: '1px solid var(--line)', borderRadius: 8, fontSize: 13 }}
                        />
                        <button className="btn btn-primary btn-sm" disabled={setArrival.isPending} onClick={saveArrival}>
                          {setArrival.isPending ? '...' : isClosed ? 'حفظ' : 'تسجيل وصول'}
                        </button>
                        {showArrival && isClosed && <button className="tp-small" onClick={() => { setShowArrival(false); setArrErr(''); }}>إلغاء</button>}
                      </span>
                    ) : (
                      <button className="tp-small no-print" onClick={startArrival}>تعديل الوصول</button>
                    )}
                  </span>
                ))}
                {trip.note && infoRow('ملاحظة', trip.note)}
            </div>
            {arrErr && <div className="err-text no-print">{arrErr}</div>}

            {linking && (
              <div className="no-print" style={{ padding: '6px 0 10px', maxWidth: 360 }}>
                <select
                  value={trip.manifest?.uid ?? ''}
                  disabled={updateTrip.isPending}
                  onChange={(e) => {
                    setLinkErr('');
                    updateTrip.mutate(
                      { id: trip.id, dto: { manifestId: e.target.value } },
                      { onSuccess: () => setLinking(false), onError: (err: any) => setLinkErr(err?.message || 'تعذر الربط') },
                    );
                  }}
                  style={{ width: '100%', padding: '8px 10px', border: '1.5px solid var(--line)', borderRadius: 9, background: '#fff', fontSize: 13 }}
                >
                  <option value="">بدون كشف</option>
                  {linkableManifests.map((m) => (
                    <option key={m.id} value={m.id}>كشف {m.no} — {fmtDate(m.date)}{m.clientName ? ` — ${m.clientName}` : ''}</option>
                  ))}
                </select>
                {linkableManifests.length === 0 && (
                  <div className="muted" style={{ fontSize: 'var(--f115)', marginTop: 4 }}>لا توجد كشوفات متاحة لـ {trip.clientName}. كشوفات مكتب الشحن ليس لها رحلة سائق.</div>
                )}
                {linkErr && <div className="err-text" style={{ fontSize: 12 }}>{linkErr}</div>}
              </div>
            )}
            {pickingInvoice && <div className="no-print"><InvoicePicker trip={trip} onDone={() => setPickingInvoice(false)} /></div>}
          </>
        )}

      </div>

      {/* الدفعات: نفس شكل جدول الرحلات في كشف السائق */}
      <div className="card" style={{ padding: 16 }}>
        {/* الناولون ودفعاته */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}><b style={{ fontSize: 15 }}>الناولون</b></div>
        {payTable(freightPays, [
          ['الناولون المتفق عليه', trip.agreedFreight],
          ['المدفوع من الناولون', freightPaid],
          ['المتبقي من الناولون', remaining, true],
        ])}
        {showPayForm && formAt === 'freight' && payForm}
        {!showPayForm && actions(<button className="tp-add" onClick={() => openPay('freight', 'freight')}>+ دفعة ناولون</button>)}

        {/* العطلة — بعد تسجيل الوصول، والسلفة بتتخصم منها */}
        {showDelay && (
          <>
            {secTitle('العطلة', isClosed && (
              <>
                {delayDays > 0 ? `${delayDays} يوم بعد ${graceDays} أيام سماح × ${EGP(feeRate)}` : 'الرحلة في المعاد — لا توجد عطلة'}
                {delayFee > 0 && (trip.party ? ` · مرحّلة على حساب ${trip.party.name}` : ' · لم تُرحَّل: لا يوجد حساب مرتبط')}
              </>
            ))}
            {payTable(delayPays, [
              ['قيمة العطلة', delayFee],
              advanceOver > 0 ? ['سلفة زيادة على السائق', advanceOver, true] : ['المتبقي من العطلة', remainingDelay, true],
            ])}
            {showPayForm && formAt === 'delay' && payForm}
            {!showPayForm && actions(
              <>
                {delayFee > 0 && <button className="tp-add" onClick={() => openPay('delay', 'delay')}>+ دفعة عطلة</button>}
                <button className="tp-add" onClick={() => openPay('advance', 'delay')}>+ سلفة</button>
              </>,
            )}
          </>
        )}
        {!showDelay && !showPayForm && actions(<button className="tp-add" onClick={() => openPay('advance', 'delay')}>+ سلفة للسائق</button>)}
        {showPayForm && formAt === 'delay' && !showDelay && payForm}

        {/* فرق الوزن — بعد الوصول بس */}
        {isClosed && (weightDiffTotal > 0 || showEditWD) && (
          <>
            {secTitle('فرق الوزن')}
            {payTable(wdPays, [
              ['قيمة فرق الوزن', weightDiffTotal],
              ['المتبقي من فرق الوزن', remainingWD, true],
            ])}
            {showPayForm && formAt === 'wd' && payForm}
            {showEditWD && (
              <div className="tp-form no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <Field label={`فرق وزن جديد (كان ${EGP(weightDiffTotal)})`}>
                  <MoneyInput value={editWDAmount} onChange={setEditWDAmount} placeholder="0.00" style={{ maxWidth: 140 }} />
                </Field>
                <button
                  className="btn btn-primary btn-sm" disabled={updateWeightDiff.isPending}
                  onClick={() => {
                    setEditWDErr('');
                    const newAmt = Number(editWDAmount);
                    if (isNaN(newAmt) || newAmt < 0) return setEditWDErr('مبلغ غير صحيح');
                    updateWeightDiff.mutate(
                      { id: trip.id, amount: newAmt },
                      { onSuccess: () => { setShowEditWD(false); setEditWDAmount(''); }, onError: (e: any) => setEditWDErr(e.message) },
                    );
                  }}
                >{updateWeightDiff.isPending ? '...' : 'حفظ'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => { setShowEditWD(false); setEditWDErr(''); }}>إلغاء</button>
                {editWDErr && <div className="err-text" style={{ fontSize: 12 }}>{editWDErr}</div>}
              </div>
            )}
            {!showPayForm && !showEditWD && actions(
              <>
                {weightDiffTotal > 0 && <button className="tp-add" onClick={() => openPay('weightDiff', 'wd')}>+ دفعة فرق وزن</button>}
                <button className="tp-add" onClick={() => { setEditWDAmount(String(weightDiffTotal)); setEditWDErr(''); setShowEditWD(true); }}>تعديل المبلغ</button>
              </>,
            )}
          </>
        )}
        {isClosed && weightDiffTotal === 0 && !showEditWD && actions(
          <button className="tp-add" onClick={() => { setEditWDAmount(''); setEditWDErr(''); setShowEditWD(true); }}>+ فرق وزن</button>,
        )}

        {/* الإجمالي النهائي */}
        <div className="tbl-wrap tp-frame" style={{ marginTop: 18 }}>
          <table>
            <tbody>
              <tr className="mf-total">
                <td><b>المتبقي للسائق</b></td>
                <td className="num" style={{ width: 180 }}>
                  <b style={{ fontSize: 17, color: totalRemaining > 0 ? 'var(--debit)' : 'var(--credit)' }}>{EGP(totalRemaining)}</b>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** يفتح رحلة سائق بالـ uid — بيستخدمه شريط السلسلة و RecordOpener. */
export function DriverTripDetailById({ uid, onBack }: { uid: string; onBack: () => void }) {
  const { data, isLoading } = useDriverTrip(uid);
  if (isLoading || !data) return <Spinner />;
  return <DriverTripDetail trip={data} onBack={onBack} />;
}

// ربط الرحلة بفاتورة بيع أو عملية بيع خارجي — رحلة واحدة = مستند واحد. بيظهر لما
// تدوس «ربط» أو «تغيير» جنب الفاتورة في سطر «مربوطة بـ».
function InvoicePicker({ trip, onDone }: { trip: DriverTrip; onDone: () => void }) {
  const { data: candidates, isLoading } = useTripInvoiceCandidates(trip.id, true);
  const link = useLinkTripInvoice();
  const linked = !!(trip.invoice ?? trip.deal);

  const choose = (invoiceId: string | null, type: 'invoice' | 'deal' = 'invoice') =>
    link.mutate({ id: trip.id, invoiceId, type }, { onSuccess: onDone });

  return (
    <div className="tp-form" style={{ margin: '6px 0 10px' }}>
      {isLoading ? <Spinner /> : !candidates?.length ? (
        <div className="muted" style={{ fontSize: 13 }}>لا توجد فواتير بيع أو عمليات بيع خارجي بدون ربط لـ {trip.clientName}</div>
      ) : (
        <div className="tbl-wrap">
          <table>
            <thead><tr><th>المستند</th><th>التاريخ</th><th>البنود</th><th style={{ width: 80 }}></th></tr></thead>
            <tbody>
              {candidates.map((c) => {
                const isCurrent = (c.type === 'deal' ? trip.deal?.id : trip.invoice?.id) === c.id;
                return (
                  <tr key={`${c.type ?? 'invoice'}:${c.id}`}>
                    <td><b>{c.type === 'deal' ? 'بيع خارجي ' : 'فاتورة '}{c.no}</b></td>
                    <td>{fmtDate(c.date)}</td>
                    <td className="muted">{[...(c.charges ?? []).map((x) => x.chargeType?.name ?? '—'), ...c.items.map((it) => it.product?.name ?? '—')].join('، ')}</td>
                    <td>
                      <button className="btn btn-primary btn-sm" onClick={() => choose(c.id, c.type ?? 'invoice')} disabled={link.isPending || isCurrent}>
                        {isCurrent ? 'مربوطة' : 'ربط'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {linked && (
        <button className="tp-small" style={{ marginTop: 8, color: 'var(--debit)' }} onClick={() => choose(null)} disabled={link.isPending}>فك ربط الفاتورة</button>
      )}
      {link.error && <div className="err-text" style={{ marginTop: 8 }}>{(link.error as any).message}</div>}
    </div>
  );
}
