'use client';

import { useEffect, useState } from 'react';
import { normalizeAr } from '@/lib/arabicSearch';
import { FreightLinePicker } from './FreightLinePicker';
import type { FreightLine } from '../dtos';
import { todayISO, EGP, fmtDate, money } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { goTo } from '@/lib/push';
import { fieldNavKeyDown } from '@/lib/field-nav';
import { useFormErrors } from '@/lib/useFormErrors';
import { PageTitle, Field, Combobox, MoneyInput } from '@/components/common';
import type { DetailRow } from '@/components/common';
import { PartyCombobox } from '../../invoices/components/PartyCombobox';
import { useAllParties } from '../../parties/hooks';
import { useAllTreasury, useTreasuryNames } from '../../treasury/hooks';
import { useAllWarehouses } from '../../warehouses/hooks';
import { useAllExpenseCategories } from '../../expense-categories/hooks';
import { useManifests } from '../../manifests/hooks';
import { ExpenseCategoriesManager } from '../../expense-categories/components/ExpenseCategoriesManager';
import { WarehouseSchedulesManager } from '../../warehouse-expenses/components/WarehouseSchedulesManager';
import { GoodsCostPicker } from './GoodsCostPicker';
import { CashDirPicker } from './CashDirPicker';
import { CashReviewModal, type TransferLeg } from './CashReviewModal';
import { byRecent, CASH_TARGETS, cashDirLabel } from '../cash';
import type { CashDir, CashTarget, GoodsMode, GoodsItem, PostEntryDto } from '../dtos';
import { useAgentRate, usePostEntry, usePendingCollections, useRecentChoices, useResolveCollection } from '../hooks';
import { useForexAgents, useEgpInAny } from '../../forex/hooks';
import { usePendingDriverTrips, useAddPayment } from '../../driver-trips/hooks';
import type { EntryType } from '../dtos';

type TabType = EntryType | 'driverPayment' | 'balanceTransfer';

const TABS: { t: TabType; label: string; perm: string }[] = [
  { t: 'collect', label: 'تحصيل من عميل', perm: 'entry.collect' },
  { t: 'paySupplier', label: 'دفع لمورد', perm: 'entry.pay' },
  { t: 'cash', label: 'صرف وتوريد نقدية', perm: 'entry.expense' },
  { t: 'transfer', label: 'تحويل بين الخزائن', perm: 'entry.transfer' },
  { t: 'balanceTransfer', label: 'تحويل بين الأطراف', perm: 'entry.partyTransfer' },
  { t: 'unknownCollect', label: 'تحصيل مجهول', perm: 'entry.unknown' },
  { t: 'partyTransfer', label: 'التحويل إلى وسيط', perm: 'entry.partyTransfer' },
  { t: 'driverPayment', label: 'سائقين', perm: 'entry.driverPayment' },
];

const NO_RATE = 'لا يوجد سعر صرف من الوكيل حتى الآن. سجّل توريد دولار من الوكيل أولاً';

/** رصيد الخزنة المختارة تحت خانتها. balance فارغ = خزنة خارج صلاحية المستخدم. */
function TreasuryBalance({ account }: { account?: { balance?: number; currency?: 'EGP' | 'USD' } }) {
  const b = account?.balance;
  return (
    <div className="treasury-balance" role="status">
      {b === undefined ? 'رصيد هذه الخزنة غير متاح لك' : <>الرصيد الحالي: <b className={`num ${b < 0 ? 'deb' : 'cre'}`}>{money(b, account?.currency)}</b></>}
    </div>
  );
}

function PendingCollections() {
  const { can } = useAuth();
  const { data: pending = [] } = usePendingCollections();
  const { data: clients } = useAllParties('CLIENT');
  const resolve = useResolveCollection();
  const [sel, setSel] = useState<Record<string, string>>({});
  const [feeEnabled, setFeeEnabled] = useState<Record<string, boolean>>({});
  const [fee, setFee] = useState<Record<string, string>>({});

  // pre-fill fee when pending items load
  useEffect(() => {
    setFeeEnabled((prev) => {
      const next = { ...prev };
      pending.forEach((p) => { if (!(p.id in next)) next[p.id] = true; });
      return next;
    });
    setFee((prev) => {
      const next = { ...prev };
      pending.forEach((p) => { if (!(p.id in next)) next[p.id] = p.expAmt ? String(p.expAmt) : '500'; });
      return next;
    });
  }, [pending]);

  if (!pending.length) return null;

  return (
    <div className="section">
      <h2>حسابات معلّقة <span style={{ color: 'var(--debit)', fontSize: 13 }}>on pending</span></h2>
      <div className="card" style={{ overflow: 'hidden' }}>
        {pending.map((p, i) => (
          <div key={p.id} style={{ padding: '14px 16px', borderBottom: i < pending.length - 1 ? '1px solid var(--line-soft)' : 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* meta row: date + amount + treasury */}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700 }}>{fmtDate(p.date)}</span>
              <span className="num" style={{ color: 'var(--credit)', fontWeight: 700 }}>{EGP(p.cashIn)}</span>
              {p.treasury?.name && <span className="muted" style={{ fontSize: 13 }}>{p.treasury.name}</span>}
              {p.note && <span className="muted" style={{ fontSize: 13 }}>{p.note} <span style={{ color: 'var(--debit)', fontWeight: 700 }}>on pending</span></span>}
            </div>
            {/* client picker */}
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)', fontWeight: 700, marginBottom: 4 }}>صاحبها</div>
              <Combobox options={clients?.data ?? []} value={sel[p.id] || ''} onChange={(id) => setSel((s) => ({ ...s, [p.id]: id }))} placeholder="اختر العميل" />
            </div>
            {/* actions */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', gap: 5, alignItems: 'center', fontWeight: 600 }}>
                <input type="checkbox" checked={feeEnabled[p.id] ?? true} onChange={(e) => setFeeEnabled((f) => ({ ...f, [p.id]: e.target.checked }))} />
                رسوم نقل
              </label>
              {feeEnabled[p.id] && (
                <MoneyInput value={fee[p.id] ?? ''} onChange={(v) => setFee((f) => ({ ...f, [p.id]: v }))} placeholder="500" style={{ width: 90 }} />
              )}
              {can('entry.resolve') && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!sel[p.id] || resolve.isPending}
                  onClick={() => resolve.mutate({
                    id: p.id,
                    partyId: sel[p.id],
                    transferFee: feeEnabled[p.id] && fee[p.id] ? Number(fee[p.id]) : undefined,
                  })}
                >
                  ترحيل لحسابه
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DriverPaymentSection() {
  const { data: trips = [] } = usePendingDriverTrips();
  const { data: treasury } = useAllTreasury();
  const addPayment = useAddPayment();

  const [date, setDate] = useState(todayISO());
  const [tripId, setTripId] = useState('');
  const [payType, setPayType] = useState<'freight' | 'delay' | 'weightDiff' | 'advance'>('freight');
  const [amount, setAmount] = useState('');
  const [treasuryId, setTreasuryId] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fe = useFormErrors({ tripId, amount: `${payType}|${amount}`, treasuryId });

  const selTrip = trips.find((t) => t.id === tripId);
  const remainingFreight    = selTrip?.remainingFreight    ?? 0;
  const remainingDelay      = selTrip?.remainingDelay      ?? 0;
  const remainingWeightDiff = selTrip?.remainingWeightDiff ?? 0;
  const canFreight    = remainingFreight    > 0;
  const canDelay      = remainingDelay      > 0;
  const canWeightDiff = remainingWeightDiff > 0;

  useEffect(() => {
    if (selTrip) {
      if (payType === 'freight'    && !canFreight    && canDelay)      setPayType('delay');
      if (payType === 'freight'    && !canFreight    && canWeightDiff) setPayType('weightDiff');
      if (payType === 'delay'      && !canDelay      && canFreight)    setPayType('freight');
      if (payType === 'weightDiff' && !canWeightDiff && canFreight)    setPayType('freight');
      // الأنواع المحدودة تتعبّى بالمتبقي؛ السلفة حرة (من غير سقف) فتُترك فاضية للكتابة.
      setAmount(payType === 'freight' ? String(remainingFreight) : payType === 'delay' ? String(remainingDelay) : payType === 'weightDiff' ? String(remainingWeightDiff) : '');
    }
  }, [tripId, payType]);

  const reset = () => { setTripId(''); setAmount(''); setNote(''); setTreasuryId(''); setMsg(''); };

  const maxAmount = payType === 'freight' ? remainingFreight : payType === 'delay' ? remainingDelay : payType === 'weightDiff' ? remainingWeightDiff : Infinity;

  const submit = () => {
    setError(''); setMsg('');
    const over = Number(amount) > maxAmount + 0.001 && (
      payType === 'freight' ? `المبلغ أكبر من الناولون المتبقي (${EGP(remainingFreight)})`
      : payType === 'delay' ? `المبلغ أكبر من العطلة المتبقية (${EGP(remainingDelay)})`
      : `المبلغ أكبر من فرق الوزن المتبقي (${EGP(remainingWeightDiff)})`);
    if (!fe.check({
      tripId: !tripId && 'اختر السائق',
      amount: !!tripId && (!(Number(amount) > 0) ? 'اكتب المبلغ' : over),
      treasuryId: !treasuryId && 'اختر الخزنة',
    })) return;
    addPayment.mutate(
      { id: tripId, dto: { date, amount: Number(amount), paymentType: payType, treasuryId, note: note || undefined } },
      {
        onSuccess: () => { setMsg('تم تسجيل الدفعة ✓'); reset(); },
        onError: (e: any) => setError(e.message),
      },
    );
  };

  return (
    <div className="form-grid" ref={fe.root}>
      <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>

      <Field label="السائق / الرحلة" full error={fe.at('tripId')}>
        <select value={tripId} onChange={(e) => { setTripId(e.target.value); setAmount(''); }} style={{ width: '100%' }}>
          <option value="">— اختر السائق —</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.driverName}{t.vehicleNo ? ` (${t.vehicleNo})` : ''} — {t.clientName}
              {(t.remainingFreight    ?? 0) > 0 ? ` · ناولون: ${EGP(t.remainingFreight    ?? 0)}` : ''}
              {(t.remainingDelay      ?? 0) > 0 ? ` · عطلة: ${EGP(t.remainingDelay      ?? 0)}` : ''}
              {(t.remainingWeightDiff ?? 0) > 0 ? ` · فرق وزن: ${EGP(t.remainingWeightDiff ?? 0)}` : ''}
            </option>
          ))}
        </select>
        {trips.length === 0 && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>لا توجد رحلات بها رصيد متبقي</div>}
      </Field>

      {selTrip && (
        <>
          <Field label="نوع الدفع">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="radio" name="dpType" value="freight" checked={payType === 'freight'} disabled={!canFreight}
                  onChange={() => { setPayType('freight'); setAmount(String(remainingFreight)); }} />
                ناولون {canFreight ? <span className="muted" style={{ fontSize: 12 }}>({EGP(remainingFreight)} متبقي)</span> : <span style={{ color: 'var(--muted)', fontSize: 'var(--f11)' }}>(سُدّد)</span>}
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="radio" name="dpType" value="delay" checked={payType === 'delay'} disabled={!canDelay}
                  onChange={() => { setPayType('delay'); setAmount(String(remainingDelay)); }} />
                عطلة {canDelay ? <span className="muted" style={{ fontSize: 12 }}>({EGP(remainingDelay)} متبقي)</span> : <span style={{ color: 'var(--muted)', fontSize: 'var(--f11)' }}>{selTrip.delayFee > 0 ? '(سُدّدت)' : '(لا يوجد)'}</span>}
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="radio" name="dpType" value="weightDiff" checked={payType === 'weightDiff'} disabled={!canWeightDiff}
                  onChange={() => { setPayType('weightDiff'); setAmount(String(remainingWeightDiff)); }} />
                فرق وزن {canWeightDiff ? <span className="muted" style={{ fontSize: 12 }}>({EGP(remainingWeightDiff)} متبقي)</span> : <span style={{ color: 'var(--muted)', fontSize: 'var(--f11)' }}>{(selTrip.weightDiffAmount ?? 0) > 0 ? '(سُدّد)' : '(لا يوجد)'}</span>}
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="radio" name="dpType" value="advance" checked={payType === 'advance'}
                  onChange={() => { setPayType('advance'); setAmount(''); }} />
                سلفة <span className="muted" style={{ fontSize: 12 }}>(تُخصم من العطلة)</span>
              </label>
            </div>
          </Field>

          <Field label={payType === 'advance' ? 'المبلغ (سلفة)' : `المبلغ (أقصى ${EGP(maxAmount)})`} error={fe.at('amount')}>
            <MoneyInput
              value={amount}
              onChange={(v) => { setAmount(Number(v) > maxAmount ? String(maxAmount) : v); }}
              placeholder="0.00"
            />
          </Field>
        </>
      )}

      <Field label="الخزنة" error={fe.at('treasuryId')}>
        <Combobox options={treasury?.data ?? []} value={treasuryId} onChange={setTreasuryId} />
      </Field>

      <Field label="البيان" full><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختياري" /></Field>

      <div style={{ gridColumn: '1/-1' }}>
        {error && <div className="err-text">{error}</div>}
        {msg && <div style={{ color: 'var(--credit)', fontWeight: 700 }}>{msg}</div>}
        <div className="toolbar" style={{ marginTop: 8, padding: 0 }}>
          <button className="btn btn-primary" onClick={submit} disabled={addPayment.isPending}>تسجيل الدفعة</button>
        </div>
      </div>
    </div>
  );
}

export function EntryForm() {
  const { can, user } = useAuth();
  const allowedTabs = TABS.filter((tb) => can(tb.perm));
  const [type, setType] = useState<TabType>('collect');
  useEffect(() => {
    if (allowedTabs.length && !allowedTabs.some((tb) => tb.t === type)) setType(allowedTabs[0].t as TabType);
  }, [allowedTabs, type]);
  const { data: clients } = useAllParties('CLIENT');
  const { data: suppliers } = useAllParties('SUPPLIER');
  const { data: agents } = useAllParties('AGENT');
  const { data: persons } = useAllParties('PERSON');
  const { data: treasury, refetch: refreshTreasury } = useAllTreasury();
  const { data: treasuryNames } = useTreasuryNames(); // كل الخزائن (وجهة التحويل لأي خزينة)
  const { data: warehouses } = useAllWarehouses();
  const { data: cats } = useAllExpenseCategories();
  const { data: forexAgents } = useForexAgents();
  const postEntry = usePostEntry();
  const egpInMutation = useEgpInAny();
  const [forexAgentId, setForexAgentId] = useState('');

  const [date, setDate] = useState(todayISO());
  const [partyId, setPartyId] = useState('');
  const [partyId2, setPartyId2] = useState('');
  const [treasuryId, setTreasuryId] = useState('');
  const [treasuryId2, setTreasuryId2] = useState('');
  const [categoryId, setCategoryId] = useState('');
  // العربية المربوطة بالمصروف (اختياري) — للبنود المعلَّمة «يُربط بعربية» زي التحميل والشفتنة
  const [manifestId, setManifestId] = useState('');
  const pickedCategory = (cats?.data ?? []).find((c) => c.id === categoryId);
  // بند شفتنة/كراتين يزيد «رصيد الكراتين» بدل ما يتسجّل مصروفاً على عربية (نفس isCartonName في الـ API)
  const cartonCategory = /شفتن[ةه]|كراتين/.test(pickedCategory?.name ?? '');
  const vehicleCategory = !!pickedCategory?.vehicleLink && !cartonCategory;
  // بند «ناولون داخلي»: يمكن تحميله على صنف من فاتورة شراء (اختياري).
  const categoryName = normalizeAr((cats?.data ?? []).find((c) => c.id === categoryId)?.name ?? '');
  const freightCategory = ['ناولون داخلي', 'نولون داخلي'].some((n) => categoryName.includes(normalizeAr(n)));
  const [freightLine, setFreightLine] = useState<FreightLine | null>(null);
  const { data: vehiclesPage } = useManifests({ pageSize: 200 });
  const [warehouseId, setWarehouseId] = useState('');
  const [cashDir, setCashDir] = useState<CashDir>('out');
  const [cashTarget, setCashTarget] = useState<CashTarget>('warehouse');
  // أول الشاشة صرف أو توريد فقط، وباقي الخانات بعد الاختيار
  const [cashPicked, setCashPicked] = useState(false);
  const { data: recent } = useRecentChoices();
  const cashStart = type === 'cash' && !cashPicked;
  // الحركة المعروضة في الملخص، لم تُسجل بعد
  const [review, setReview] = useState<{ dto: PostEntryDto; title: string; amount: string; rows: DetailRow[]; done: string } | null>(null);
  // جهة «شحن»: نوع مصروف العربية (تحميل/شفتنة/تطريد/مصاريف)
  const [shipKind, setShipKind] = useState<'LOADING' | 'SHIFTING' | 'EVICTION' | 'OTHER'>('LOADING');
  const showFreightPicker = type === 'cash' && cashDir === 'out' && (cashTarget === 'warehouse' || cashTarget === 'external') && freightCategory;
  const [goodsMode, setGoodsMode] = useState<GoodsMode>('invoices');
  const [invoiceIds, setInvoiceIds] = useState<string[]>([]);
  const [goodsItems, setGoodsItems] = useState<GoodsItem[]>([]);
  // صاحب العهدة بيتاخد من نفس الدروب ليست بتاعة باقي الأطراف. الـ API لسه بياخد
  // الاسم، فبنمسك الاتنين: الـ id للاختيار في الليستة، والاسم للإرسال.
  const [holderName, setHolderName] = useState('');
  const [holderId, setHolderId] = useState('');
  // وجهة تسوية العهدة عند التوريد: خزنة (رد كاش) / عميل (يتحمّلها) / بند (مصروف)
  const [custodyDest, setCustodyDest] = useState<'treasury' | 'client' | 'category'>('treasury');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'debit' | 'credit'>('debit');
  const [addFee, setAddFee] = useState(false);
  const [feeAmount, setFeeAmount] = useState('500');
  const [expensePartyId, setExpensePartyId] = useState('');
  const [note, setNote] = useState('');
  // بيان اختياري يظهر للعميل في بوابته بدل "استلام نقدية"
  const [clientNote, setClientNote] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fe = useFormErrors({
    amount, partyId, partyId2: `${partyId2 && partyId}|${partyId2}`, treasuryId: `${treasuryId && partyId}|${treasuryId}`, treasuryId2: `${treasuryId2 && treasuryId}|${treasuryId2}`,
    forexAgentId, holderName, categoryId, warehouseId, manifestId,
    rate: `${date}|${treasuryId}|${treasuryId2}`,
  });

  const parties = type === 'collect' ? clients?.data ?? [] : suppliers?.data ?? [];
  // Every party (client + supplier + agent) — for the ledger-only party-to-party transfer.
  const allParties = [...(clients?.data ?? []), ...(suppliers?.data ?? []), ...(agents?.data ?? [])];
  const treasuryCur = (treasury?.data.find((t) => t.id === treasuryId) as any)?.currency;
  const treasury2Cur = (treasuryNames?.find((t) => t.id === treasuryId2) as any)?.currency;
  const selParty = type === 'collect' ? clients?.data.find((c) => c.id === partyId) : type === 'paySupplier' ? suppliers?.data.find((s) => s.id === partyId) : undefined;
  // الطرف المختار حسب نوع الحركة/الجهة — عشان نظهر رصيده الحالي وانا بعمل المعاملة.
  const activeParty =
    type === 'collect' ? clients?.data.find((c) => c.id === partyId)
    : type === 'paySupplier' ? suppliers?.data.find((s) => s.id === partyId)
    : type === 'adjust' ? allParties.find((p) => p.id === partyId)
    : type === 'cash' && cashTarget === 'client' ? clients?.data.find((c) => c.id === partyId)
    : type === 'cash' && cashTarget === 'supplier' ? suppliers?.data.find((s) => s.id === partyId)
    : type === 'cash' && cashTarget === 'account' ? allParties.find((p) => p.id === partyId)
    : type === 'cash' && cashTarget === 'custody' ? persons?.data.find((p) => p.id === holderId) ?? persons?.data.find((p) => p.name === holderName.trim())
    : undefined;
  const selPartyCur = (selParty as any)?.currency;
  // السعر يخص حساب بالجنيه مع خزنة بالدولار فقط. حساب بالدولار مع خزنة بالدولار = نفس الرقم،
  // ومع خزنة بالجنيه ممنوع: الدفع لمورد الدولار عن طريق الوكيل.
  const usdPay = (type === 'collect' || type === 'paySupplier') && selPartyCur !== 'USD' && treasuryCur === 'USD';
  const usdMismatch = (type === 'collect' || type === 'paySupplier') && selPartyCur === 'USD' && !!treasuryCur && treasuryCur !== 'USD';
  const usdMismatchMsg = type === 'collect'
    ? 'تحصيل الدولار يتم في خزنة بالدولار.'
    : 'الدفع لمورد الدولار يتم عن طريق الوكيل، أو من خزنة بالدولار.';
  const diffCur = type === 'transfer' && !!treasuryCur && !!treasury2Cur && treasuryCur !== treasury2Cur;
  const { data: agentRate } = useAgentRate(date, diffCur);
  // المستلم بعملة الخزنة الأخرى، بنفس حساب الـ API
  const transferIn = !diffCur ? Number(amount) || 0
    : !agentRate?.rate ? null
    : treasuryCur === 'USD' ? (Number(amount) || 0) * agentRate.rate : (Number(amount) || 0) / agentRate.rate;
  const fromAccount = treasury?.data.find((t) => t.id === treasuryId);
  const toAccount = treasury?.data.find((t) => t.id === treasuryId2);

  const reset = () => {
    fe.clear();
    setAmount(''); setNote(''); setClientNote(''); setPartyId(''); setPartyId2('');
    setTreasuryId(''); setTreasuryId2(''); setCategoryId(''); setWarehouseId(''); setManifestId(''); setFreightLine(null);
    setAddFee(false); setFeeAmount('500'); setForexAgentId(''); setExpensePartyId('');
    setInvoiceIds([]); setGoodsItems([]); setHolderName(''); setHolderId('');
    setCustodyDest('treasury'); setCashPicked(false);
  };

  const pickCashTarget = (t: CashTarget) => {
    setCashTarget(t);
    setPartyId(''); setWarehouseId(''); setCategoryId(''); setManifestId(''); setFreightLine(null);
    setHolderName(''); setHolderId(''); setCustodyDest('treasury');
  };
  const pickCashDir = (d: CashDir) => {
    setError(''); setMsg(''); fe.clear();
    if (!cashPicked) {
      const last = CASH_TARGETS.find((t) => t.id === recent?.targets[0]);
      if (last) pickCashTarget(last.id);
      setCashPicked(true);
    } else if (cashTarget === 'custody' && d !== cashDir) {
      setCustodyDest('treasury'); setPartyId(''); setCategoryId('');
    }
    setCashDir(d);
  };

  /** صفوف ملخص الحركة: ما سيُسجل فقط. */
  const cashRows = (dto: PostEntryDto): DetailRow[] => {
    const nameIn = (list: { id: string; name: string }[] | undefined, id?: string) => list?.find((x) => x.id === id)?.name;
    const vehicle = (vehiclesPage?.data ?? []).find((m) => m.id === dto.manifestId);
    const settle = { treasury: 'رد عهدة كاش', client: 'تحويل العهدة على عميل', category: 'تحويل العهدة لبند مصروف' };
    const goods = dto.goodsMode === 'invoices' ? `${dto.invoiceIds?.length ?? 0} فاتورة` : `${dto.goodsItems?.length ?? 0} صنف`;
    const rows: [string, string | undefined | null | false][] = [
      ['الجهة', CASH_TARGETS.find((t) => t.id === cashTarget)?.name],
      ['صاحب العهدة', dto.holderName],
      ['نوع عملية العهدة', dto.custodyDest && settle[dto.custodyDest]],
      [cashTarget === 'supplier' ? 'المورد' : cashTarget === 'account' ? 'الحساب' : 'العميل', nameIn([...allParties], dto.partyId)],
      ['المخزن', nameIn(warehouses?.data, dto.warehouseId)],
      ['البند', nameIn(cats?.data, dto.categoryId)],
      ['نوع المصروف', dto.shipKind && { LOADING: 'تحميل', SHIFTING: 'شفتنة', EVICTION: 'تطريد', OTHER: 'مصاريف' }[dto.shipKind]],
      ['العربية', vehicle && `كشف ${vehicle.no} — ${vehicle.clientName}`],
      ['الناولون على صنف', dto.freightProductId && freightLine && `${freightLine.productName} — فاتورة ${freightLine.invoiceNo}`],
      ['التوزيع على', dto.goodsMode && goods],
      [cashDir === 'out' ? 'من خزنة' : 'إلى خزنة', nameIn(treasury?.data, dto.treasuryId)],
      ['التاريخ', fmtDate(dto.date)],
      ['البيان', dto.note],
    ];
    return rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
  };

  /** الخزنتان في ملخص التحويل، من الأرصدة الحالية: تتحدث لو تغير الرصيد والملخص مفتوح. */
  const transferLegs = (): TransferLeg[] => [
    { name: fromAccount?.name ?? '', out: true, before: fromAccount?.balance, amount: Number(amount) || 0, currency: treasuryCur },
    { name: treasuryNames?.find((t) => t.id === treasuryId2)?.name ?? '', out: false, before: toAccount?.balance, amount: transferIn ?? 0, currency: treasury2Cur },
  ];

  const confirmReview = () => {
    if (!review || postEntry.isPending) return;
    setError('');
    postEntry.mutate(review.dto, {
      onSuccess: () => { setReview(null); setMsg(review.done); reset(); },
      onError: (e: any) => setError(e.message),
    });
  };

  const submit = () => {
    setError(''); setMsg('');
    const noAmount = !(Number(amount) > 0) && 'اكتب المبلغ';

    if (type === 'partyTransfer') {
      // المبلغ للوكيل لازم يخرج من خزنة — من غيرها رصيد الوكيل يزيد من غير حركة مقابلة.
      if (!fe.check({
        forexAgentId: !forexAgentId && 'اختر الوكيل',
        treasuryId: !treasuryId && 'اختر الخزنة التي يخرج منها المبلغ',
        amount: noAmount,
      })) return;
      egpInMutation.mutate(
        { agentUid: forexAgentId, dto: { date, egpAmount: Number(amount), treasuryId: treasuryId || undefined, note: note || undefined } },
        {
          onSuccess: () => { setMsg('تم التحويل إلى الوكيل ✓'); reset(); },
          onError: (e: any) => setError(e.message),
        },
      );
      return;
    }

    // Ledger-only transfer between any two parties (client↔supplier↔client) — moves the
    // balance from one party to another without touching a treasury.
    if (type === 'balanceTransfer') {
      if (!fe.check({
        partyId: !partyId && 'اختر الطرف الدائن (سيُسجل له)',
        partyId2: !partyId2 ? 'اختر الطرف المدين (سيُسجل عليه)' : partyId === partyId2 && 'لا يمكن التحويل لنفس الطرف',
        amount: noAmount,
      })) return;
      postEntry.mutate(
        { type: 'partyTransfer', date, amount: Number(amount), partyId, partyId2, note: note || undefined },
        {
          onSuccess: () => { setMsg('تم التحويل بين الأطراف ✓'); reset(); },
          onError: (e: any) => setError(e.message),
        },
      );
      return;
    }

    // صرف وتوريد نقدية موحّد بجهة
    if (type === 'cash') {
      // تسوية العهدة لعميل/بند مالهاش خزنة (الكاش خرج وقت صرف العهدة).
      const custodySettleClient = cashTarget === 'custody' && cashDir === 'in' && custodyDest === 'client';
      const custodySettleCategory = cashTarget === 'custody' && cashDir === 'in' && custodyDest === 'category';
      const needsTreasury = cashTarget !== 'account' && !custodySettleClient && !custodySettleCategory;
      if (!fe.check({
        amount: noAmount,
        treasuryId: needsTreasury && !treasuryId && 'اختر الخزنة',
        partyId: !partyId && (
          cashTarget === 'client' ? 'اختر العميل'
          : cashTarget === 'supplier' ? 'اختر المورد'
          : cashTarget === 'account' ? 'اختر الحساب'
          : custodySettleClient && 'اختر العميل الذي ستُحوّل إليه العهدة'),
        holderName: cashTarget === 'custody' && !holderName.trim() && 'اختر صاحب العهدة، أو أضفه من نفس الخانة',
        categoryId: !categoryId && (custodySettleCategory ? 'اختر بند المصروف' : cashTarget === 'external' && 'اختر بند المصروف الخارجي'),
        warehouseId: cashTarget === 'warehouse' && !warehouseId && 'اختر المخزن',
        manifestId: cashTarget === 'shipping' && !manifestId && 'اختر العربية',
      })) return;
      const dto: PostEntryDto = {
          type: 'cash', date, amount: Number(amount),
          cashDir, cashTarget,
          treasuryId: needsTreasury ? treasuryId : undefined,
          partyId: (cashTarget === 'client' || cashTarget === 'supplier' || cashTarget === 'account' || custodySettleClient) ? partyId : undefined,
          holderName: cashTarget === 'custody' ? holderName.trim() : undefined,
          custodyDest: cashTarget === 'custody' && cashDir === 'in' ? custodyDest : undefined,
          warehouseId: (cashTarget === 'warehouse' || cashTarget === 'goods') ? warehouseId || undefined : undefined,
          categoryId: (cashTarget === 'warehouse' || cashTarget === 'external' || custodySettleCategory) ? categoryId || undefined : undefined,
          manifestId: cashTarget === 'shipping' ? manifestId : (cashTarget === 'warehouse' || cashTarget === 'external') && vehicleCategory && manifestId ? manifestId : undefined,
          shipKind: cashTarget === 'shipping' ? shipKind : undefined,
          ...(showFreightPicker && freightLine ? { freightInvoiceId: freightLine.invoiceId, freightProductId: freightLine.productId } : {}),
          ...(cashTarget === 'goods' ? {
            goodsMode,
            invoiceIds: goodsMode === 'invoices' ? invoiceIds : undefined,
            goodsItems: goodsMode !== 'invoices' ? goodsItems.filter((g) => g.productId) : undefined,
          } : {}),
          note: note || undefined,
      };
      const cur = dto.treasuryId ? treasuryCur : activeParty?.currency;
      const label = cashDirLabel(cashDir, cashTarget);
      const title = `${label.title} (${label.hint})`;
      setReview({ dto, title, amount: money(dto.amount, cur), rows: cashRows(dto), done: `تم تسجيل الحركة: ${title} ${money(dto.amount, cur)} ✓` });
      return;
    }

    // تحقّق قبل الإرسال للأنواع اللي مكانتش بتتحقّق (تحصيل/دفع لمورد/تحويل/تحصيل مجهول/تسوية)
    const transfer = type === 'transfer';
    if (!fe.check({
      partyId: !partyId && (type === 'collect' ? 'اختر العميل' : type === 'paySupplier' ? 'اختر المورد' : type === 'adjust' && 'اختر الحساب'),
      treasuryId: !treasuryId
        ? (transfer ? 'اختر الخزنة المُحوَّل منها' : ['collect', 'unknownCollect', 'paySupplier'].includes(type) && 'اختر الخزنة')
        : usdMismatch && usdMismatchMsg,
      treasuryId2: transfer && (!treasuryId2 ? 'اختر الخزنة المُحوَّل إليها' : treasuryId === treasuryId2 && 'لا يمكن التحويل لنفس الخزنة'),
      amount: noAmount,
      rate: diffCur && agentRate?.rate === null && NO_RATE,
    })) return;

    if (transfer) {
      const to = treasuryNames?.find((t) => t.id === treasuryId2)?.name ?? '';
      const total = money(Number(amount), treasuryCur);
      refreshTreasury();
      setReview({
        dto: { type: 'transfer', date, amount: Number(amount), treasuryId, treasuryId2, note: note || undefined },
        title: 'تحويل بين الخزائن', amount: total,
        rows: [{ label: 'التاريخ', value: fmtDate(date) }, ...(note ? [{ label: 'البيان', value: note }] : [])],
        done: `تم تحويل ${total} إلى ${to} ✓`,
      });
      return;
    }

    postEntry.mutate(
      {
        type: type as EntryType, date, amount: Number(amount),
        partyId: type === 'expense' ? expensePartyId || undefined : ['collect', 'paySupplier', 'adjust'].includes(type) ? partyId : undefined,
        treasuryId: type !== 'adjust' ? treasuryId : undefined,
        categoryId: type === 'expense' ? categoryId : undefined,
        direction: type === 'adjust' ? direction : undefined,
        transferFee: (type === 'collect' || type === 'unknownCollect') && addFee ? Number(feeAmount) || undefined : undefined,
        note: note || undefined,
        clientNote: type === 'collect' ? clientNote || undefined : undefined,
      },
      {
        onSuccess: () => {
          setMsg('تم تسجيل الحركة ✓');
          reset();
        },
        onError: (e: any) => setError(e.message),
      },
    );
  };

  return (
    <>
      <PageTitle title="الإدخال اليومي" subtitle="التحصيل، الدفع للموردين، المصاريف، التحويلات وتسوية الحسابات" />
      <div className="card" onKeyDown={fieldNavKeyDown} ref={fe.root}>
        <div className="toolbar entry-tabs" style={{ padding: 14 }}>
          {allowedTabs.map((tb) => (
            <button key={tb.t} className={`btn btn-sm ${type === tb.t ? 'btn-primary' : 'btn-ghost'}`} style={{ whiteSpace: 'nowrap' }} onClick={() => { setType(tb.t); setCashPicked(false); setError(''); setMsg(''); fe.clear(); }}>{tb.label}</button>
          ))}
        </div>

        {type === 'driverPayment' ? (
          <div style={{ padding: '0 16px 16px' }}>
            <DriverPaymentSection />
          </div>
        ) : (
          <>
            {type === 'cash' && <CashDirPicker value={cashPicked ? cashDir : null} target={cashTarget} onPick={pickCashDir} />}
            {!cashStart && <div className="form-grid">
              <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>

              {type === 'cash' && (
                <>
                  <Field label="الجهة">
                    <select value={cashTarget} onChange={(e) => pickCashTarget(e.target.value as CashTarget)}>
                      {byRecent(CASH_TARGETS, recent?.targets).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </Field>

                  {cashTarget === 'custody' && (
                    <Field label="نوع عملية العهدة">
                      {cashDir === 'in' && (
                        <select value={custodyDest} onChange={(e) => { setCustodyDest(e.target.value as typeof custodyDest); setPartyId(''); setCategoryId(''); }}>
                          <option value="treasury">⬇ رد عهدة كاش (تدخل الخزنة)</option>
                          <option value="client">↩ تحويل العهدة على عميل (بدون خزنة)</option>
                          <option value="category">↩ تحويل العهدة لبند مصروف (بدون خزنة)</option>
                        </select>
                      )}
                      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                        {cashDir === 'out' ? 'صرف عهدة: يخرج المبلغ من الخزنة ويُسجل على الشخص.'
                          : custodyDest === 'client' ? 'تُقفل عهدة الشخص وتُحوّل إلى حساب العميل بدون خزنة.'
                          : custodyDest === 'category' ? 'تُقفل عهدة الشخص ويُسجل المبلغ مصروفاً على البند بدون خزنة.'
                          : 'يرجع المبلغ إلى الخزنة وتُقفل عهدة الشخص.'}
                      </div>
                    </Field>
                  )}

                  {cashTarget === 'custody' && (
                    <Field label="صاحب العهدة" error={fe.at('holderName')}>
                      <PartyCombobox
                        parties={persons?.data ?? []}
                        value={holderId}
                        onChange={(id, p) => {
                          setHolderId(id);
                          setHolderName(p?.name ?? persons?.data.find((x) => x.id === id)?.name ?? '');
                        }}
                        role="PERSON"
                      />
                    </Field>
                  )}

                  {cashTarget === 'custody' && cashDir === 'in' && custodyDest === 'client' && (
                    <Field label="العميل (تُحمّل عليه العهدة)" error={fe.at('partyId')}>
                      <PartyCombobox parties={clients?.data ?? []} value={partyId} onChange={setPartyId} role="CLIENT" />
                    </Field>
                  )}

                  {cashTarget === 'custody' && cashDir === 'in' && custodyDest === 'category' && (
                    <Field label="بند المصروف" full error={fe.at('categoryId')}>
                      <Combobox options={byRecent(cats?.data ?? [], recent?.categories)} value={categoryId} onChange={setCategoryId} placeholder="اختر البند" />
                      <div style={{ marginTop: 8 }}>
                        <ExpenseCategoriesManager canManage addOnly />
                      </div>
                    </Field>
                  )}

                  {(cashTarget === 'client' || cashTarget === 'supplier') && (
                    <Field label={cashTarget === 'client' ? 'العميل' : 'المورد'} error={fe.at('partyId')}>
                      <PartyCombobox
                        parties={cashTarget === 'client' ? (clients?.data ?? []) : (suppliers?.data ?? [])}
                        value={partyId}
                        onChange={setPartyId}
                        role={cashTarget === 'supplier' ? 'SUPPLIER' : 'CLIENT'}
                      />
                    </Field>
                  )}

                  {cashTarget === 'account' && (
                    <Field label="الحساب" error={fe.at('partyId')}>
                      <PartyCombobox parties={allParties} value={partyId} onChange={setPartyId} role="CLIENT" />
                    </Field>
                  )}

                  {(cashTarget === 'warehouse' || cashTarget === 'goods') && (
                    <Field label={cashTarget === 'warehouse' ? 'المخزن' : 'المخزن (اختياري)'} error={fe.at('warehouseId')}>
                      <Combobox options={warehouses?.data ?? []} value={warehouseId} onChange={setWarehouseId} placeholder={cashTarget === 'goods' ? 'اختياري' : undefined} />
                    </Field>
                  )}

                  {cashTarget === 'goods' && (
                    <GoodsCostPicker
                      mode={goodsMode}
                      setMode={setGoodsMode}
                      invoiceIds={invoiceIds}
                      setInvoiceIds={setInvoiceIds}
                      goodsItems={goodsItems}
                      setGoodsItems={setGoodsItems}
                    />
                  )}

                  {(cashTarget === 'warehouse' || cashTarget === 'external') && (
                    <Field label={cashTarget === 'external' ? 'بند المصروف الخارجي' : 'بند مصروف المخزن'} full error={fe.at('categoryId')}>
                      <Combobox
                        options={byRecent((cats?.data ?? []).filter((c) => (c.group ?? 'WAREHOUSE') === (cashTarget === 'external' ? 'EXTERNAL' : 'WAREHOUSE')), recent?.categories)}
                        value={categoryId} onChange={setCategoryId}
                        placeholder={cashTarget === 'external' ? 'اختر البند' : 'اختياري'}
                      />
                      <div style={{ marginTop: 8 }}>
                        <ExpenseCategoriesManager
                          canManage addOnly
                          allowDelete={cashTarget === 'warehouse'}
                          onlyGroup={cashTarget === 'external' ? 'EXTERNAL' : 'WAREHOUSE'}
                        />
                      </div>
                    </Field>
                  )}

                  {showFreightPicker && (
                    <Field label="تحميل الناولون على صنف (اختياري)" full>
                      <FreightLinePicker value={freightLine} onChange={setFreightLine} />
                    </Field>
                  )}

                  {cashTarget === 'loading' && (
                    <div className="muted" style={{ fontSize: 12.5, gridColumn: '1 / -1' }}>
                      الصرف يقلّل رصيد «العمالة» (صفحة الشحن ← العمالة)، والتوريد يزيده. التحميل والشفتنة محسوبان على العربية، فالسداد لا يُحسب مصروفاً مرة ثانية.
                    </div>
                  )}

                  {(cashTarget === 'cartons' || ((cashTarget === 'warehouse' || cashTarget === 'external') && cartonCategory)) && (
                    <div className="muted" style={{ fontSize: 12.5, gridColumn: '1 / -1' }}>
                      الصرف يزيد رصيد الكراتين (صفحة الشحن ← الكراتين)، والتوريد ينقصه. التكلفة تُحسب على العربية عند تسجيل الشفتنة في كشفها.
                    </div>
                  )}

                  {cashTarget === 'shipping' && (
                    <>
                      <Field label="نوع المصروف">
                        <select value={shipKind} onChange={(e) => setShipKind(e.target.value as typeof shipKind)}>
                          <option value="LOADING">تحميل</option>
                          <option value="EVICTION">تطريد</option>
                          <option value="OTHER">مصاريف</option>
                        </select>
                      </Field>
                      <Field label="العربية" full error={fe.at('manifestId')}>
                        <Combobox
                          options={(vehiclesPage?.data ?? []).map((m) => ({
                            id: m.id,
                            name: `كشف ${m.no} — ${[m.vehicleNo, m.trailerNo].filter(Boolean).join(' / ') || 'بدون رقم'} — ${m.clientName} — ${fmtDate(m.date)}`,
                          }))}
                          value={manifestId}
                          onChange={setManifestId}
                          placeholder="اختر العربية"
                        />
                      </Field>
                      <div className="muted" style={{ fontSize: 12.5, gridColumn: '1 / -1' }}>
                        المبلغ يدخل تكاليف العربية في صفحة «الشحن» وكشف العربية وربح الشحن.
                      </div>
                    </>
                  )}

                  {(cashTarget === 'warehouse' || cashTarget === 'external') && vehicleCategory && (
                    <Field label="العربية (اختياري)" full>
                      <Combobox
                        options={(vehiclesPage?.data ?? []).map((m) => ({
                          id: m.id,
                          name: `كشف ${m.no} — ${[m.vehicleNo, m.trailerNo].filter(Boolean).join(' / ') || 'بدون رقم'} — ${m.clientName} — ${fmtDate(m.date)}`,
                        }))}
                        value={manifestId}
                        onChange={setManifestId}
                        placeholder="اختر العربية لربط المصروف بتكاليف شحنها"
                      />
                    </Field>
                  )}
                </>
              )}

              {(type === 'collect' || type === 'paySupplier' || type === 'adjust') && (
                <Field label={type === 'collect' ? 'العميل' : type === 'paySupplier' ? 'المورد' : 'الحساب'} error={fe.at('partyId')}>
                  <PartyCombobox
                    parties={type === 'adjust' ? [...(clients?.data ?? []), ...(suppliers?.data ?? []), ...(agents?.data ?? [])] : parties}
                    value={partyId}
                    onChange={setPartyId}
                    role={type === 'paySupplier' ? 'SUPPLIER' : 'CLIENT'}
                  />
                </Field>
              )}

              {type === 'partyTransfer' && (
                <Field label="الوكيل" error={fe.at('forexAgentId')}>
                  <select value={forexAgentId} onChange={(e) => setForexAgentId(e.target.value)}>
                    <option value="">— اختر الوكيل —</option>
                    {(forexAgents ?? []).map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </Field>
              )}

              {type === 'balanceTransfer' && (
                <>
                  <Field label="الطرف الدائن (يُسجل له)" error={fe.at('partyId')}>
                    <PartyCombobox parties={allParties} value={partyId} onChange={setPartyId} role="CLIENT" />
                  </Field>
                  <Field label="الطرف المدين (يُسجل عليه)" error={fe.at('partyId2')}>
                    <PartyCombobox parties={allParties} value={partyId2} onChange={setPartyId2} role="CLIENT" />
                  </Field>
                  <div className="muted" style={{ fontSize: 12, gridColumn: '1/-1' }}>
                    يُسجَّل المبلغ <b>له</b> للطرف الأول، و<b>عليه</b> للطرف الثاني.
                  </div>
                </>
              )}

              {type === 'expense' && (
                <Field label="العميل (اختياري)">
                  <Combobox options={clients?.data ?? []} value={expensePartyId} onChange={setExpensePartyId} placeholder="اختياري — لتسجيله على حساب عميل" />
                </Field>
              )}

              {type === 'expense' && (
                <Field label="بند المصروف" full>
                  <Combobox options={cats?.data ?? []} value={categoryId} onChange={setCategoryId} />
                  <div style={{ marginTop: 8 }}>
                    <ExpenseCategoriesManager canManage addOnly />
                  </div>
                </Field>
              )}

              {type !== 'adjust' && type !== 'balanceTransfer' && !(type === 'cash' && cashTarget === 'account')
                && !(type === 'cash' && cashTarget === 'custody' && cashDir === 'in' && (custodyDest === 'client' || custodyDest === 'category')) && (
                <Field label={type === 'transfer' ? 'من حساب' : type === 'partyTransfer' ? 'من خزنة' : 'حساب الخزنة'} error={fe.at('treasuryId') ?? (usdMismatch ? usdMismatchMsg : undefined)}>
                  <Combobox options={byRecent(treasury?.data ?? [], recent?.treasuries)} value={treasuryId} onChange={setTreasuryId} />
                  {type === 'transfer' && treasuryId && <TreasuryBalance account={fromAccount} />}
                </Field>
              )}

              {type === 'transfer' && (
                <Field label="إلى حساب (أي خزنة)" error={fe.at('treasuryId2')}>
                  <Combobox options={treasuryNames ?? []} value={treasuryId2} onChange={setTreasuryId2} />
                  {treasuryId2 && treasuryNames && <TreasuryBalance account={toAccount} />}
                </Field>
              )}

              {type === 'adjust' && (
                <Field label="اتجاه التسوية">
                  <select value={direction} onChange={(e) => setDirection(e.target.value as 'debit' | 'credit')}>
                    <option value="debit">عليه (يزيد المستحق عليه)</option>
                    <option value="credit">له (يقلل المستحق عليه)</option>
                  </select>
                </Field>
              )}

              <Field label={usdPay ? 'المبلغ (ج.م)' : diffCur ? `المبلغ (${treasuryCur})` : selPartyCur === 'USD' ? 'المبلغ ($)' : 'المبلغ'} error={fe.at('amount') ?? fe.at('rate')}>
                <MoneyInput value={amount} onChange={setAmount} placeholder="0.00" />
                {(usdPay || diffCur) && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>يُحسب بسعر صرف الوكيل في تاريخ الحركة.</div>}
              </Field>
              {activeParty && (
                // يفتح كشف الحساب في نافذة فوق الصفحة، فتبقى الحركة كما هي
                <button type="button" className="party-balance" disabled={!can('ledger')} onClick={() => goTo(`/ledger?p=${activeParty.id}`)}>
                  رصيد {activeParty.name} الحالي: <span className={(activeParty.balance ?? 0) >= 0 ? 'deb' : 'cre'}>{money(Math.abs(activeParty.balance ?? 0), activeParty.currency)} {(activeParty.balance ?? 0) >= 0 ? 'عليه' : 'له'}</span>
                  {can('ledger') && <span className="party-balance-go">فتح كشف الحساب ←</span>}
                </button>
              )}
              <Field label="البيان" full><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              {type === 'collect' && (
                <Field label="ملاحظة تظهر للعميل (اختياري)" full>
                  <input value={clientNote} onChange={(e) => setClientNote(e.target.value)} placeholder="بدونها يظهر للعميل: استلام نقدية" />
                </Field>
              )}
            </div>}
            {(type === 'collect' || type === 'unknownCollect') && (
              <div className="fee-row">
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, flex: 1 }}>
                  <input type="checkbox" checked={addFee} onChange={(e) => setAddFee(e.target.checked)} />
                  <span>إضافة رسوم نقل {type === 'unknownCollect' ? '(تُسجَّل وقت الترحيل)' : '(تُسجَّل على العميل)'}</span>
                </label>
                {addFee && <MoneyInput value={feeAmount} onChange={setFeeAmount} placeholder="500" style={{ width: 110, minWidth: 0 }} />}
              </div>
            )}
            {!review && <div className="err-text" style={{ padding: '0 16px' }}>{error}</div>}
            {msg && <div role="status" style={{ padding: cashStart ? '0 16px 16px' : '0 16px', color: 'var(--credit)', fontWeight: 700 }}>{msg}</div>}
            {!cashStart && <div className="toolbar" style={{ padding: 16 }}>
              <button className="btn btn-primary entry-submit" onClick={submit} disabled={postEntry.isPending}>تسجيل الحركة</button>
            </div>}
          </>
        )}
      </div>

      {review && (
        <CashReviewModal
          title={review.title} amount={review.amount} rows={review.rows}
          legs={review.dto.type === 'transfer' ? transferLegs() : undefined} error={error} saving={postEntry.isPending}
          onConfirm={confirmReview} onEdit={() => { setReview(null); setError(''); }}
        />
      )}

      {type === 'cash' && cashPicked && cashTarget === 'warehouse' && user?.isPrimary && <WarehouseSchedulesManager />}

      <PendingCollections />
    </>
  );
}
