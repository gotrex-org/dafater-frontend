'use client';

import { useEffect, useRef, useState } from 'react';
import { money, EGP, todayISO, QTY } from '@/lib/format';
import { useNavigationGuard } from '@/lib/useNavigationGuard';
import { fieldNavKeyDown } from '@/lib/field-nav';
import { PageTitle, Field, Combobox, MoneyInput, withCurrent } from '@/components/common';
import { useAllParties } from '../../parties/hooks';
import { partiesApi } from '../../parties/api';
import { useAllProducts, useCreateProduct, useUpdateProduct, useLastPrices } from '../../products/hooks';
import { useAllWarehouses, useWarehouseStock } from '../../warehouses/hooks';
import { useAllTreasury } from '../../treasury/hooks';
import { useContractors } from '../../contractors/hooks';
import { ManifestEditor } from '../../manifests/components/ManifestEditor';
import { useCreateInvoice, useUpdateInvoice } from '../hooks';
import { invoicesApi } from '../api';
import { ProductCombobox } from '../../products/components/ProductCombobox';
import { PartyCombobox } from './PartyCombobox';
import { CommissionPicker } from './CommissionPicker';
import { useChargeTypes } from '../../charge-types/hooks';
import type { Invoice, InvoiceKind } from '../dtos';
import type { InvoiceDraft } from '../draftTypes';

interface Line {
  _key: number; productId: string; qty: string; price: string;
  freight: string; freightTreasuryId: string; freightNote: string; // ناولون — خزنة + بيان
  // الناولون من خزنة، أو على مقاول (له على حسابه) ومعاه دفع اختياري الآن من خزنة.
  freightBy?: 'treasury' | 'contractor'; freightContractorId?: string; freightPaid?: string;
  tea: string; teaTreasuryId: string; teaNote: string;             // شاي — خزنة + بيان
  commQty: string; commPrice: string; commPartyId: string; // عمولة = عدد × سعر لمين
  showFreight?: boolean; showTea?: boolean; showComm?: boolean; // أي إضافات مفعّلة من زر الثلاث نقاط
  bnd?: boolean;
}
// سطر بند شحن (نولون/تحميل/شفتنة…) — جدول منفصل عن الأصناف ولا يؤثر على المخزون.
interface ChargeLine { _key: number; chargeTypeId: string; qty: string; price: string; note: string; manifestId?: string }
let _nextKey = 0;
const blankLine = (): Line => ({ _key: _nextKey++, productId: '', qty: '', price: '', freight: '', freightTreasuryId: '', freightNote: '', tea: '', teaTreasuryId: '', teaNote: '', commQty: '', commPrice: '', commPartyId: '' });
const blankCharge = (chargeTypeId = ''): ChargeLine => ({ _key: _nextKey++, chargeTypeId, qty: '1', price: '', note: '' });
let _draftSeq = 0;
const newDraftId = () => `draft_${++_draftSeq}_${Date.now()}`;

interface Props {
  kind: InvoiceKind;
  onClose: () => void;
  /** when editing an existing invoice */
  invoice?: Invoice;
  onUpdated?: () => void;
  /** hydrate the whole form from a previously minimized draft */
  initialDraft?: InvoiceDraft;
  /** when provided, a "تصغير" button collapses the editor into the drafts dock */
  onMinimize?: (draft: InvoiceDraft) => void;
}

export function InvoiceEditor({ kind, onClose, invoice, onUpdated, initialDraft, onMinimize }: Props) {
  const d = initialDraft?.state;
  const editInvoiceId = invoice?.id ?? initialDraft?.invoiceId;
  const isEdit = !!editInvoiceId;
  const draftIdRef = useRef(initialDraft?.id ?? newDraftId());
  const role = kind === 'SALE' ? 'CLIENT' : 'SUPPLIER';
  const { data: parties } = useAllParties(role);
  const { data: products } = useAllProducts();
  const { data: warehouses } = useAllWarehouses();
  const { data: treasury } = useAllTreasury();
  const { data: chargeTypes } = useChargeTypes();
  // قيم الفاتورة نفسها تفضل ظاهرة عند التعديل حتى لو مش في القوايم (مؤرشفة أو خارج صلاحية المستخدم).
  const partyOptions = withCurrent(parties?.data ?? [], [invoice?.party]);
  const productOptions = withCurrent(products?.data ?? [], (invoice?.items ?? []).map((it) => it.product));
  const warehouseOptions = withCurrent(warehouses?.data ?? [], [invoice?.warehouse]);
  const treasuryOptions = withCurrent(treasury?.data ?? [], [
    invoice?.treasury,
    ...(invoice?.items ?? []).flatMap((it) => [it.freightTreasury, it.teaTreasury]),
  ]);
  // مقاولين النوالين الداخلية — لناولون الصنف على مقاول بدل الخزنة.
  const { data: contractors } = useContractors();
  const contractorOptions = withCurrent((contractors ?? []).map((c) => ({ id: c.id, name: c.name })), (invoice?.items ?? []).map((it) => it.freightContractor));
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();

  const [registering, setRegistering] = useState(false);
  const [regName, setRegName] = useState('');
  const [regUnit, setRegUnit] = useState('');
  const [regErr, setRegErr] = useState('');
  const registerProduct = () => {
    if (!regName.trim()) { setRegErr('اكتب اسم الصنف'); return; }
    setRegErr('');
    createProduct.mutate(
      { name: regName.trim(), unit: regUnit.trim() || undefined },
      { onSuccess: () => { setRegName(''); setRegUnit(''); setRegistering(false); }, onError: (e: any) => setRegErr(e.message) },
    );
  };

  const [no, setNo] = useState(d?.no ?? invoice?.no ?? '');
  const [date, setDate] = useState(d?.date ?? invoice?.date?.slice(0, 10) ?? todayISO());
  const [partyId, setPartyId] = useState(d?.partyId ?? invoice?.party?.id ?? '');
  const [directSale, setDirectSale] = useState(d?.directSale ?? false);
  const [directSaleLoading, setDirectSaleLoading] = useState(false);
  // توكن يتزوّد مع كل تبديل — عشان لو اليوزر شال العلامة قبل ما الطلب يرجع، نتجاهل النتيجة القديمة
  const directSaleToken = useRef(0);

  // "بيع مباشر" — skip picking a customer by silently using a shared system
  // party (created once, reused every time) instead.
  const toggleDirectSale = (on: boolean) => {
    const token = ++directSaleToken.current;
    setDirectSale(on);
    if (on) {
      setDirectSaleLoading(true);
      partiesApi.directSale()
        .then((p) => { if (token === directSaleToken.current) setPartyId(p.id); })
        .finally(() => { if (token === directSaleToken.current) setDirectSaleLoading(false); });
    } else {
      setPartyId('');
    }
  };

  // Auto-fill invoice number when party is selected (create mode only). Never clobber a
  // number the user already typed or that came back with a restored draft.
  useEffect(() => {
    if (!partyId || isEdit) return;
    invoicesApi.nextNo(partyId).then(({ no: n }) => setNo((cur) => cur || n)).catch(() => {});
  }, [partyId, isEdit]);
  const [warehouseId, setWarehouseId] = useState(d?.warehouseId ?? invoice?.warehouse?.id ?? '');
  const { data: stock } = useWarehouseStock(warehouseId || undefined);
  const stockByProduct = new Map((stock ?? []).map((r) => [r.productId, r]));
  // فاتورة بيع معلقة: محفوظة بدون أي تأثير لحد ما تترحّل.
  const wasPending = !!invoice?.pending;
  // المتاح للبيع = رصيد المخزن + كميات الفاتورة دي نفسها لو كانت مسجّلة على نفس المخزن
  // (عند التعديل الرصيد الحالي مخصوم منه كمياتها القديمة).
  const ownQty = new Map<string, number>();
  if (invoice && !invoice.fake && !invoice.pending && invoice.warehouse?.id === warehouseId) {
    for (const it of invoice.items) ownQty.set(it.productId, (ownQty.get(it.productId) ?? 0) + it.qty);
  }
  const availableOf = (productId: string) => (stockByProduct.get(productId)?.qty ?? 0) + (ownQty.get(productId) ?? 0);
  const { data: lastPrices, isFetched: lastPricesReady } = useLastPrices(kind);
  const lastPriceByProduct = new Map((lastPrices ?? []).map((r) => [r.productId, r]));
  // في فاتورة بيع بنعرض كمان سعر الشراء — الثابت على الصنف، وإلا آخر سعر اشترينا بيه.
  const { data: lastBuyPrices } = useLastPrices('PURCHASE');
  const lastBuyByProduct = new Map((lastBuyPrices ?? []).map((r) => [r.productId, r]));
  // إظهار/إخفاء عمود سعر الشراء في فاتورة البيع — الاختيار بيفضل محفوظ للمستخدم.
  const [showCost, setShowCost] = useState<boolean>(() => {
    try { return localStorage.getItem('dafater:invoice:showCost') !== '0'; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem('dafater:invoice:showCost', showCost ? '1' : '0'); } catch {}
  }, [showCost]);
  // التعديل بيفتح على نفس الخزنة اللي اتسجّلت على الفاتورة — زي باقي الحقول.
  const [treasuryId, setTreasuryId] = useState(d?.treasuryId ?? invoice?.treasury?.id ?? '');
  const [paid, setPaid] = useState(d?.paid ?? (invoice ? String(invoice.paid || '') : ''));
  const [discount, setDiscount] = useState(d?.discount ?? (invoice?.discount ? String(invoice.discount) : ''));
  const [fake, setFake] = useState(d?.fake ?? invoice?.fake ?? false);
  const [note, setNote] = useState(d?.note ?? invoice?.note ?? '');
  const [lines, setLines] = useState<Line[]>(
    d?.lines?.length
      ? d.lines.map((l) => ({ _key: _nextKey++, productId: l.productId, qty: l.qty, price: l.price, bnd: l.bnd,
          freight: l.freight ?? '', freightTreasuryId: l.freightTreasuryId ?? '', freightNote: l.freightNote ?? '',
          freightBy: l.freightContractorId ? 'contractor' : 'treasury', freightContractorId: l.freightContractorId ?? '', freightPaid: l.freightPaid ?? '',
          tea: l.tea ?? '', teaTreasuryId: l.teaTreasuryId ?? '', teaNote: l.teaNote ?? '',
          commQty: l.commQty ?? '', commPrice: l.commPrice ?? '', commPartyId: l.commPartyId ?? '',
          showFreight: !!l.freight, showTea: !!l.tea, showComm: !!(l.commQty || l.commPartyId) }))
      : invoice?.items.length
        ? invoice.items.map((it) => ({ _key: _nextKey++, productId: it.productId, qty: String(it.qty), price: String(it.price),
            freight: it.freight ? String(it.freight) : '', freightTreasuryId: it.freightTreasury?.id ?? '', freightNote: it.freightNote ?? '',
            freightBy: it.freightContractor ? 'contractor' : 'treasury', freightContractorId: it.freightContractor?.id ?? '', freightPaid: it.freightPaid ? String(it.freightPaid) : '',
            tea: it.tea ? String(it.tea) : '', teaTreasuryId: it.teaTreasury?.id ?? '', teaNote: it.teaNote ?? '',
            commQty: it.commissionQty ? String(it.commissionQty) : '', commPrice: it.commissionPrice ? String(it.commissionPrice) : '',
            commPartyId: it.commissionParty?.id ?? '',
            showFreight: !!it.freight, showTea: !!it.tea, showComm: !!(it.commissionQty || it.commissionParty) }))
        : [blankLine()],
  );
  const [charges, setCharges] = useState<ChargeLine[]>(
    d?.charges
      ? d.charges.map((c) => ({ _key: _nextKey++, chargeTypeId: c.chargeTypeId, qty: c.qty, price: c.price, note: c.note ?? '', manifestId: c.manifestId }))
      : (invoice?.charges ?? []).map((c) => ({
          _key: _nextKey++, chargeTypeId: c.chargeType?.id ?? '', qty: String(c.qty), price: String(c.price),
          note: c.note ?? '', manifestId: c.manifest?.id,
        })),
  );
  const setCharge = (i: number, patch: Partial<ChargeLine>) =>
    setCharges((cs) => cs.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  // A restored draft already carries its lines — don't re-inject pinned defaults over them.
  const [prefilled, setPrefilled] = useState(isEdit || !!initialDraft);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Invoice | null>(null);
  const [makeManifest, setMakeManifest] = useState(false);
  const [menuFor, setMenuFor] = useState<number | null>(null); // زر الثلاث نقاط المفتوح (حسب _key)
  const [showExtras, setShowExtras] = useState<boolean>(!!(d?.discount && Number(d.discount) > 0) || !!invoice?.discount);

  // prefill pinned lines for new invoices — which items pin depends on the invoice kind
  useEffect(() => {
    // البيع بيستنى آخر الأسعار، لأنها بتسبق السعر الثابت.
    if (prefilled || !products || (kind === 'SALE' && !lastPricesReady)) return;
    const pinned = products.data.filter((p) => (kind === 'SALE' ? p.pinSale : p.pinPurchase));
    // الأصناف المثبّتة بتظهر كسطور جاهزة بعد سطر صنف فاضي، بنفس السعر التلقائي بتاع
    // اختيار الصنف. بنود الشحن (نولون/تحميل/شفتنة) بقت جدول منفصل تحت، مش أصناف.
    if (pinned.length) setLines([blankLine(), ...pinned.map((p) => {
      const auto = autoPriceFor(p.id);
      return { ...blankLine(), productId: p.id, price: auto !== undefined ? String(auto) : '' };
    })]);
    setPrefilled(true);
  }, [products, prefilled, kind, lastPricesReady]);

  const isDirty = isEdit || !!partyId || lines.some((l) => !!(l.productId || l.qty || l.price)) || charges.some((c) => !!(c.chargeTypeId && c.price));
  useNavigationGuard(isDirty);
  const handleClose = () => {
    if (isDirty && !window.confirm('في بيانات لم تُحفظ — هل تريد المغادرة بدون حفظ؟')) return;
    onClose();
  };

  // Snapshot the whole form into a serializable draft so it can be minimized and
  // restored later (even after navigating to another page).
  const buildDraft = (): InvoiceDraft => {
    const party = partyOptions.find((p) => p.id === partyId);
    const kindLabel = kind === 'SALE' ? 'بيع' : 'شراء';
    const who = party ? ` — ${party.name}` : directSale ? ' — بيع مباشر' : '';
    return {
      id: draftIdRef.current,
      kind,
      invoiceId: editInvoiceId,
      title: `فاتورة ${kindLabel}${no ? ` رقم ${no}` : ''}${who}`,
      updatedAt: Date.now(),
      state: {
        no, date, partyId, directSale, warehouseId, treasuryId, paid, discount, fake, note,
        exchangeRate: '',
        lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, price: l.price, bnd: l.bnd, freight: l.freight, freightTreasuryId: l.freightTreasuryId, freightNote: l.freightNote, freightContractorId: l.freightBy === 'contractor' ? l.freightContractorId : undefined, freightPaid: l.freightBy === 'contractor' ? l.freightPaid : undefined, tea: l.tea, teaTreasuryId: l.teaTreasuryId, teaNote: l.teaNote, commQty: l.commQty, commPrice: l.commPrice, commPartyId: l.commPartyId })),
        charges: charges.map((c) => ({ chargeTypeId: c.chargeTypeId, qty: c.qty, price: c.price, note: c.note, manifestId: c.manifestId })),
      },
    };
  };
  const handleMinimize = () => onMinimize?.(buildDraft());

  const selectedParty = partyOptions.find((p) => p.id === partyId);
  const isUSD = selectedParty?.currency === 'USD';
  // الدولار لا يدخل خزنة بالجنيه بنفس الرقم. مدفوع قديم على الفاتورة يبقى ظاهراً كما هو.
  const treasuryCur = (treasury?.data ?? []).find((t) => t.id === treasuryId)?.currency;
  const usdCashBlocked = !fake && isUSD && treasuryCur !== 'USD' && !(isEdit && Number(invoice?.paid) > 0);
  const paidNow = fake || usdCashBlocked ? 0 : Number(paid) || 0;
  // شراء دولار: لا يُكتب سعر صرف. الفاتورة تتسعّر بالجنيه من دفعات الوكيل للمورد (FIFO).
  const usdPurchase = isUSD && kind !== 'SALE';
  const cur = isUSD ? 'USD' : 'EGP';

  // إجمالي الفاتورة = إجمالي الأصناف (تجارة) + إجمالي بنود الشحن (شحن)
  const itemsTotal = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const chargeQty = (c: ChargeLine) => (c.qty === '' ? 1 : Number(c.qty) || 0);
  const chargesTotal = charges.reduce((s, c) => s + chargeQty(c) * (Number(c.price) || 0), 0);
  const total = itemsTotal + chargesTotal;
  const disc = Math.min(Number(discount) || 0, total); // الخصم لا يتجاوز الإجمالي
  const netTotal = total - disc;

  // البيع من رصيد فعلي فقط: الصنف اللي كميته (مجموع سطوره) أكبر من المتاح في مخزن الفاتورة.
  // كمية ما زادتش عن المسجّل قبل كده على الفاتورة بتعدّي — نفس قاعدة السيرفر.
  const needByProduct = new Map<string, number>();
  if (kind === 'SALE' && warehouseId) {
    for (const l of lines) {
      const p = l.productId ? productOptions.find((x) => x.id === l.productId) : undefined;
      if (!p || p.service || !(Number(l.qty) > 0)) continue;
      needByProduct.set(p.id, (needByProduct.get(p.id) ?? 0) + Number(l.qty));
    }
  }
  const shortProducts = new Set(
    [...needByProduct].filter(([id, q]) => q > (ownQty.get(id) ?? 0) + 1e-9 && q > availableOf(id) + 1e-9).map(([id]) => id),
  );
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  // السعر الثابت المحفوظ على الصنف حسب نوع الفاتورة. 0/فاضي = مفيش سعر ثابت.
  const fixedPriceOf = (p?: { salePrice?: number; purchasePrice?: number }) => {
    const v = kind === 'SALE' ? p?.salePrice : p?.purchasePrice;
    return v && v > 0 ? v : undefined;
  };
  // السعر اللي بيتحط تلقائيًا أول ما تختار الصنف:
  //   بيع  → آخر سعر بيع للصنف، ولو ماتباعش قبل كده يقع على السعر الثابت.
  //   شراء → السعر الثابت، ولو مفيش يقع على آخر سعر شراء.
  const autoPriceFor = (id: string) => {
    const fixed = fixedPriceOf(products?.data.find((p) => p.id === id));
    const lastRaw = lastPriceByProduct.get(id)?.price;
    const last = lastRaw && lastRaw > 0 ? lastRaw : undefined;
    return kind === 'SALE' ? last ?? fixed : fixed ?? last;
  };
  // اختيار صنف في سطر: بيملا السعر تلقائيًا — وقابل للتعديل بعدها عادي،
  // والتعديل على الفاتورة مبيغيّرش السعر الثابت المحفوظ على الصنف.
  // سعر مكتوب بالفعل في السطر مبيتمسحش.
  const pickProduct = (i: number, id: string) => {
    const auto = autoPriceFor(id);
    setLines((ls) => ls.map((l, idx) => {
      if (idx !== i) return l;
      const keep = Number(l.price) > 0;
      return { ...l, productId: id, price: keep || auto === undefined ? l.price : String(auto) };
    }));
  };

  // mode: 'normal' = حفظ عادي (المعلقة بتفضل معلقة) · 'pending' = حفظ فاتورة جديدة معلقة ·
  // 'post' = حفظ الفاتورة المعلقة وترحيلها.
  const save = (mode: 'normal' | 'pending' | 'post' = 'normal') => {
    setError('');
    const willBeEffective = !fake && (mode === 'post' || (mode === 'normal' && !wasPending));
    if (kind === 'SALE' && willBeEffective && shortProducts.size > 0) {
      const names = [...shortProducts].map((id) => productOptions.find((p) => p.id === id)?.name ?? '').join('، ');
      return setError(`الرصيد في المخزن لا يكفي: ${names}. يمكن حفظ الفاتورة معلقة وترحيلها عند توفر الرصيد`);
    }
    const items = lines
      .filter((l) => l.productId && Number(l.qty) > 0)
      .map((l) => ({
        productId: l.productId, qty: Number(l.qty), price: Number(l.price) || 0,
        freight: Number(l.freight) || 0,
        ...(Number(l.freight) > 0 && l.freightBy === 'contractor' && l.freightContractorId
          ? { freightContractorId: l.freightContractorId, freightPaid: Math.min(Number(l.freightPaid) || 0, Number(l.freight) || 0) }
          : {}),
        ...(Number(l.freight) > 0 && l.freightTreasuryId && (l.freightBy !== 'contractor' || Number(l.freightPaid) > 0) ? { freightTreasuryId: l.freightTreasuryId } : {}),
        ...(Number(l.freight) > 0 && l.freightNote.trim() ? { freightNote: l.freightNote.trim() } : {}),
        tea: Number(l.tea) || 0,
        ...(Number(l.tea) > 0 && l.teaTreasuryId ? { teaTreasuryId: l.teaTreasuryId } : {}),
        ...(Number(l.tea) > 0 && l.teaNote.trim() ? { teaNote: l.teaNote.trim() } : {}),
        commissionQty: Number(l.commQty) || 0,
        commissionPrice: Number(l.commPrice) || 0,
        ...(l.commPartyId && Number(l.commQty) > 0 && Number(l.commPrice) > 0 ? { commissionPartyId: l.commPartyId } : {}),
      }));
    const chargeRows = charges.filter((c) => c.chargeTypeId && chargeQty(c) * (Number(c.price) || 0) !== 0);
    if (charges.some((c) => !c.chargeTypeId && Number(c.price) > 0)) return setError('اختر اسم البند في جدول بنود الشحن');
    const chargesDto = chargeRows.map((c) => ({
      chargeTypeId: c.chargeTypeId, qty: chargeQty(c), price: Number(c.price) || 0,
      ...(c.note.trim() ? { note: c.note.trim() } : {}),
      ...(c.manifestId ? { manifestId: c.manifestId } : {}),
    }));
    if (!partyId) return setError('اختر الطرف');
    if (!warehouseId) return setError('اختر المخزن');
    if (items.length === 0 && chargesDto.length === 0) return setError('أضف صنفاً أو بند شحن واحداً على الأقل');
    if (paidNow > 0 && !treasuryId) return setError('حددت مبلغاً مدفوعاً. اختر الخزنة التي يخرج منها المبلغ أو يدخل إليها');
    // الناولون والشاي يخرجان من خزنة البند، أو من خزنة الفاتورة لو البند بدون خزنة.
    {
      const i = lines.filter((l) => l.productId && Number(l.qty) > 0)
        .findIndex((l) => Number(l.freight) > 0 && l.freightBy === 'contractor' && !l.freightContractorId);
      if (i >= 0) return setError(`الصنف رقم ${i + 1}: اختر المقاول الذي عليه الناولون`);
    }
    if (willBeEffective && !treasuryId) {
      // على مقاول: الخزنة مطلوبة للجزء المدفوع الآن فقط.
      const freightCash = (it: (typeof items)[number]) => ('freightContractorId' in it && it.freightContractorId ? (it.freightPaid ?? 0) : it.freight);
      const i = items.findIndex((it) => (freightCash(it) > 0 && !it.freightTreasuryId) || (it.tea > 0 && !it.teaTreasuryId));
      if (i >= 0) return setError(`الصنف رقم ${i + 1}: حددت ناولوناً أو شاياً. اختر الخزنة التي يخرج منها المبلغ`);
    }


    if (isEdit) {
      updateInvoice.mutate(
        {
          id: editInvoiceId!,
          dto: {
            date, partyId, warehouseId, items, charges: chargesDto,
            paid: paidNow,
            discount: fake ? undefined : disc || undefined,
            fake,
            ...(mode === 'post' ? { pending: false } : {}),
            treasuryId: fake ? undefined : treasuryId || undefined,
            note: note || undefined,
          },
        },
        {
          onSuccess: (res) => {
            // غير المالك: التعديل اتبعت للمالك والفاتورة لسه زي ما هي
            if (res && !('id' in res)) window.alert('تم إرسال التعديل إلى المالك. الفاتورة لا تتغير حتى يوافق عليه.');
            onUpdated?.();
          },
          onError: (e: any) => setError(e.message),
        },
      );
    } else {
      createInvoice.mutate(
        {
          kind, no: no.trim() || undefined, date, partyId, warehouseId, fake,
          ...(mode === 'pending' && kind === 'SALE' && !fake ? { pending: true } : {}),
          items, charges: chargesDto, paid: paidNow, discount: fake ? undefined : disc || undefined, treasuryId: fake ? undefined : treasuryId || undefined, note: note || undefined,
        },
        // Purchase invoices never make a vehicle manifest — just close. Sales offer it,
        // except a pending one: it has no effect until it is posted.
        { onSuccess: (inv) => { if (kind === 'SALE' && !inv.pending) setSaved(inv); else onClose(); }, onError: (e: any) => setError(e.message) },
      );
    }
  };

  if (saved && makeManifest) {
    return (
      <ManifestEditor
        onClose={onClose}
        onCreated={onClose}
        initial={{
          // الربط بالفاتورة هو اللي بيخلّي العربية تظهر كتاب جوّاها (ManifestTabs)
          invoiceId: saved.id,
          clientName: saved.party?.name ?? '',
          items: saved.items.filter((it) => !it.product?.service).map((it) => ({ name: it.product?.name ?? '', qty: it.qty })),
        }}
      />
    );
  }

  if (saved) {
    return (
      <>
        <PageTitle title={`تم حفظ ${kind === 'SALE' ? 'فاتورة البيع' : 'فاتورة الشراء'} رقم ${saved.no} ✅`} />
        <div className="card" style={{ padding: 22 }}>
          <p style={{ fontSize: 16, fontWeight: 700, marginTop: 0 }}>هل تريد عمل كشف عربية لهذه الفاتورة؟</p>
          <p className="muted" style={{ marginTop: -6 }}>سيتم نقل اسم العميل والأصناف تلقائيًا، وتكمل بيانات السائق والعربية.</p>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <button className="btn btn-primary" onClick={() => setMakeManifest(true)}>نعم، اعمل كشف عربية</button>
            <button className="btn btn-ghost" onClick={onClose}>لا، تم</button>
          </div>
        </div>
      </>
    );
  }

  const isPending = isEdit ? updateInvoice.isPending : createInvoice.isPending;

  return (
    <>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <button className="btn btn-ghost btn-sm" onClick={handleClose}>→ رجوع لقائمة الفواتير</button>
        {onMinimize && (
          <button className="btn btn-ghost btn-sm" title="تصغير الفاتورة — تبقى مفتوحة ويمكن إكمالها لاحقاً" onClick={handleMinimize}>🗕 تصغير</button>
        )}
      </div>
      <PageTitle title={isEdit ? `تعديل ${kind === 'SALE' ? 'فاتورة بيع' : 'فاتورة شراء'} رقم ${invoice?.no ?? no}` : kind === 'SALE' ? 'فاتورة بيع جديدة' : 'فاتورة شراء جديدة'} />
      <div className="card" onKeyDown={fieldNavKeyDown}>
        <div className="form-grid">
          {!isEdit && (
            <Field label="رقم الفاتورة">
              <input
                value={no}
                readOnly
                placeholder=""
                title="رقم تلقائي — يظهر بعد اختيار الطرف"
                style={{ fontWeight: 700, textAlign: 'center', width: `${Math.max((no?.length || 0) + 2, 4)}ch` }}
              />
              {!partyId && <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>تلقائي بعد اختيار {role === 'CLIENT' ? 'العميل' : 'المورد'}</div>}
            </Field>
          )}
          <Field label="التاريخ"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 'fit-content', maxWidth: '100%' }} /></Field>
          <Field label={kind === 'SALE' ? 'العميل' : 'المورد'}>
            {directSale ? (
              <span className="muted" style={{ fontSize: 13 }}>{directSaleLoading ? '...' : 'بيع مباشر — بدون عميل محدد'}</span>
            ) : (
              <PartyCombobox parties={partyOptions} value={partyId} onChange={setPartyId} role={role} />
            )}
            {!directSale && selectedParty && selectedParty.balance !== undefined && (
              <div style={{ fontSize: 12.5, marginTop: 4, fontWeight: 700 }}>
                رصيده الحالي: <span className={(selectedParty.balance ?? 0) >= 0 ? 'deb' : 'cre'}>{money(Math.abs(selectedParty.balance ?? 0), cur)} {(selectedParty.balance ?? 0) >= 0 ? 'عليه' : 'له'}</span>
              </div>
            )}
            {kind === 'SALE' && !isEdit && (
              <label className="check-inline" style={{ fontSize: 12, fontWeight: 600, marginTop: 6 }}>
                <input type="checkbox" checked={directSale} onChange={(e) => toggleDirectSale(e.target.checked)} />
                بيع مباشر (بدون اختيار عميل)
              </label>
            )}
          </Field>
          <Field label="المخزن">
            <Combobox options={warehouseOptions} value={warehouseId} onChange={setWarehouseId} />
          </Field>
          <Field label="البيان (اختياري)" full><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Field label="نوع الفاتورة" full>
            <label className="check-inline" style={{ fontWeight: 700, color: fake ? 'var(--debit)' : undefined }}>
              <input type="checkbox" checked={fake} onChange={(e) => setFake(e.target.checked)} />
              فاتورة وهمية (مستند فقط — مش هتتسجّل في الحسابات ولا الخزنة ولا المخزن)
            </label>
          </Field>
        </div>

        {fake && (
          <div style={{ padding: '6px 16px', background: 'var(--debit-bg, #fdecea)', borderRadius: 8, margin: '0 16px 8px', fontWeight: 700, fontSize: 13, color: 'var(--debit)' }}>
            ⚠️ فاتورة وهمية — بتتطبع كمستند بس، ومش بتأثّر على رصيد الطرف ولا الخزنة ولا المخزن ولا التقارير.
          </div>
        )}

        {wasPending && !fake && (
          <div style={{ padding: '6px 16px', background: '#fdf3e1', borderRadius: 8, margin: '0 16px 8px', fontWeight: 700, fontSize: 13, color: '#8a5a12' }}>
            فاتورة معلقة: لا تؤثر على حساب العميل ولا الخزنة ولا المخزن حتى ترحيلها. الترحيل يتطلب رصيداً فعلياً في المخزن.
          </div>
        )}

        {isUSD && (
          <>
            <div style={{ padding: '6px 16px', background: 'var(--debit-bg)', borderRadius: 8, margin: '0 16px 8px', fontWeight: 700, fontSize: 13, color: 'var(--debit)' }}>
              $ فاتورة دولارية — جميع الأسعار بالدولار
              {!usdPurchase && <div style={{ fontWeight: 500, marginTop: 4 }}>تُحوَّل الفاتورة إلى الجنيه بسعر صرف الوكيل في تاريخها.</div>}
              {usdPurchase && (
                <div style={{ fontWeight: 500, marginTop: 4 }}>
                  تُحوَّل الفاتورة إلى الجنيه تلقائياً بسعر صرف دفعات الوكيل للمورد، من الأقدم إلى الأحدث.
                  الجزء الذي لم تقابله دفعة بعد يبقى غير مسعّر حتى يتم التوريد.
                </div>
              )}
            </div>
          </>
        )}
        <div className="tbl-wrap combo-table invoice-items">
          <table>
            <thead><tr>
              <th>الكمية</th>
              <th>الصنف</th>
              <th>
                السعر {isUSD ? '($)' : '(ج.م)'}
                {kind === 'SALE' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    title={showCost ? 'إخفاء سعر الشراء' : 'إظهار سعر الشراء'}
                    style={{ marginInlineStart: 6, fontSize: 13, padding: '1px 5px', lineHeight: 1 }}
                    onClick={() => setShowCost((v) => !v)}
                  >{showCost ? '🙈' : '👁'}</button>
                )}
              </th>
              {kind === 'SALE' && showCost && <th>سعر الشراء</th>}
              <th>الإجمالي</th>
              <th></th>
            </tr></thead>
            <tbody>
              {lines.map((l, i) => {
                const prod = l.productId ? productOptions.find((p) => p.id === l.productId) : undefined;
                const stockRow = prod && !prod.service ? stockByProduct.get(l.productId) : undefined;
                const lastPrice = prod ? lastPriceByProduct.get(l.productId) : undefined;
                // سعر الشراء المعروض في فاتورة البيع: الثابت على الصنف، وإلا آخر سعر شراء فعلي.
                const lastBuy = prod ? lastBuyByProduct.get(l.productId) : undefined;
                const fixedCost = prod?.purchasePrice && prod.purchasePrice > 0 ? prod.purchasePrice : undefined;
                const cost = fixedCost ?? lastBuy?.price;
                const pinned = prod ? (kind === 'SALE' ? !!prod.pinSale : !!prod.pinPurchase) : false;
                return (
                  <tr key={l._key}>
                    <td><MoneyInput value={l.qty} onChange={(v) => setLine(i, { qty: v })} placeholder="0" style={{ width: 80 }} /></td>
                    <td style={{ minWidth: 320 }}>
                      <ProductCombobox
                        products={productOptions}
                        value={l.productId}
                        onChange={(id) => pickProduct(i, id)}
                      />
                      {prod && !prod.service && (
                        <div style={{ fontSize: 12, marginTop: 3, fontWeight: 700 }} className={(stockRow?.qty ?? 0) < 0 || shortProducts.has(l.productId) ? 'deb' : 'muted'}>
                          {warehouseId
                            ? `الرصيد بالمخزن: ${QTY(stockRow?.qty ?? 0)} ${stockRow?.unit || prod.unit || ''}`
                            : 'اختر المخزن لمعرفة الرصيد'}
                          {shortProducts.has(l.productId) && ` · الكمية أكبر من المتاح (${QTY(Math.max(availableOf(l.productId), 0))})`}
                        </div>
                      )}
                      {(() => {
                        const extras = (Number(l.freight) || 0) + (Number(l.tea) || 0) + (Number(l.commQty) || 0) * (Number(l.commPrice) || 0);
                        const anyExtra = l.showFreight || l.showTea || l.showComm;
                        if (!anyExtra) return null;
                        const netUnit = Number(l.qty) > 0 ? Number(l.price) + extras / Number(l.qty) : Number(l.price);
                        return (
                          <div style={{ marginTop: 6, display: 'grid', gap: 4, padding: 6, background: 'var(--line-soft)', borderRadius: 8, fontSize: 12 }}>
                            {l.showFreight && (
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ minWidth: 42, fontWeight: 700 }}>ناولون</span>
                                <MoneyInput value={l.freight} onChange={(v) => setLine(i, { freight: v })} placeholder="مبلغ" style={{ width: 78 }} />
                                <select
                                  value={l.freightBy ?? 'treasury'}
                                  onChange={(e) => setLine(i, { freightBy: e.target.value as 'treasury' | 'contractor', freightPaid: '' })}
                                  style={{ padding: '6px 6px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 12 }}
                                >
                                  <option value="treasury">من خزنة</option>
                                  <option value="contractor">على مقاول</option>
                                </select>
                                {l.freightBy === 'contractor' ? (
                                  <>
                                    <div style={{ width: 120 }}>
                                      <Combobox options={contractorOptions} value={l.freightContractorId ?? ''} onChange={(id) => setLine(i, { freightContractorId: id })} placeholder="اختر المقاول" />
                                    </div>
                                    <span className="muted" style={{ fontSize: 11 }}>دفع الآن</span>
                                    <MoneyInput value={l.freightPaid ?? ''} onChange={(v) => setLine(i, { freightPaid: v })} placeholder="اختياري" style={{ width: 78 }} />
                                    {Number(l.freightPaid) > 0 && (
                                      <div style={{ width: 104 }}>
                                        <Combobox options={treasuryOptions} value={l.freightTreasuryId} onChange={(id) => setLine(i, { freightTreasuryId: id })} placeholder="من خزنة" />
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <div style={{ width: 104 }}>
                                    <Combobox options={treasuryOptions} value={l.freightTreasuryId} onChange={(id) => setLine(i, { freightTreasuryId: id })} placeholder="اختر الخزنة" />
                                  </div>
                                )}
                                <input value={l.freightNote} onChange={(e) => setLine(i, { freightNote: e.target.value })} placeholder="بيان" style={{ width: 120, padding: '7px 9px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }} />
                                <button className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto', color: 'var(--debit)' }} onClick={() => setLine(i, { showFreight: false, freight: '', freightTreasuryId: '', freightNote: '', freightBy: 'treasury', freightContractorId: '', freightPaid: '' })}>×</button>
                                {l.freightBy === 'contractor' && Number(l.freight) > 0 && (
                                  <div className="muted" style={{ fontSize: 11, flexBasis: '100%' }}>
                                    {Number(l.freightPaid) > 0
                                      ? `يُدفع ${EGP(Math.min(Number(l.freightPaid), Number(l.freight)))} الآن، والباقي ${EGP(Math.max(Number(l.freight) - Number(l.freightPaid), 0))} يُرحّل على حساب المقاول في النوالين الداخلية`
                                      : 'بدون دفع: الناولون كله يُرحّل على حساب المقاول في النوالين الداخلية'}
                                  </div>
                                )}
                              </div>
                            )}
                            {l.showTea && (
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ minWidth: 42, fontWeight: 700 }}>شاي</span>
                                <MoneyInput value={l.tea} onChange={(v) => setLine(i, { tea: v })} placeholder="مبلغ" style={{ width: 78 }} />
                                <span className="muted" style={{ fontSize: 11 }}>من خزنة</span>
                                <div style={{ width: 104 }}>
                                  <Combobox options={treasuryOptions} value={l.teaTreasuryId} onChange={(id) => setLine(i, { teaTreasuryId: id })} placeholder="اختر الخزنة" />
                                </div>
                                <input value={l.teaNote} onChange={(e) => setLine(i, { teaNote: e.target.value })} placeholder="بيان" style={{ width: 120, padding: '7px 9px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }} />
                                <button className="btn btn-ghost btn-sm" style={{ marginInlineStart: 'auto', color: 'var(--debit)' }} onClick={() => setLine(i, { showTea: false, tea: '', teaTreasuryId: '', teaNote: '' })}>×</button>
                              </div>
                            )}
                            {l.showComm && (
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ minWidth: 42, fontWeight: 700 }}>عمولة</span>
                                <MoneyInput value={l.commQty} onChange={(v) => setLine(i, { commQty: v })} placeholder="عدد" style={{ width: 60 }} />
                                <span className="muted">×</span>
                                <MoneyInput value={l.commPrice} onChange={(v) => setLine(i, { commPrice: v })} placeholder="سعر" style={{ width: 70 }} />
                                <span className="num" style={{ fontWeight: 700 }}>= {money((Number(l.commQty) || 0) * (Number(l.commPrice) || 0), cur)}</span>
                                <div style={{ minWidth: 150, flex: 1 }}>
                                  <CommissionPicker value={l.commPartyId} onChange={(id) => setLine(i, { commPartyId: id })} current={invoice?.items.find((it) => it.commissionParty?.id === l.commPartyId)?.commissionParty} />
                                </div>
                                <button className="btn btn-ghost btn-sm" style={{ color: 'var(--debit)' }} onClick={() => setLine(i, { showComm: false, commQty: '', commPrice: '', commPartyId: '' })}>×</button>
                              </div>
                            )}
                            {extras > 0 && Number(l.qty) > 0 && (
                              <div className="muted" style={{ fontSize: 11.5 }}>صافي سعر الوحدة عليك: <b>{money(netUnit, cur)}</b></div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      <MoneyInput value={l.price} onChange={(v) => setLine(i, { price: v })} placeholder="0" style={{ width: 110 }} />
                      {lastPrice && (
                        <div
                          className="muted"
                          style={{ fontSize: 12, marginTop: 3, cursor: 'pointer' }}
                          title="اضغط لاستخدام آخر سعر"
                          onClick={() => setLine(i, { price: String(lastPrice.price) })}
                        >
                          آخر سعر: {money(lastPrice.price, cur)}
                        </div>
                      )}
                    </td>
                    {kind === 'SALE' && showCost && (
                      <td className="num line-cost" style={{ fontSize: 12.5 }}>
                        {/* على الموبايل رأس الجدول مخفي — فالعنوان جنب الرقم */}
                        <span className="cost-label muted" style={{ fontWeight: 400 }}>سعر الشراء: </span>
                        {cost === undefined ? (
                          <span className="muted">—</span>
                        ) : (
                          <span
                            style={{ fontWeight: 700 }}
                            title={fixedCost !== undefined ? 'سعر الشراء الثابت المحفوظ على الصنف' : 'آخر سعر شراء فعلي'}
                          >
                            {money(cost, cur)}
                            {fixedCost === undefined && <span className="muted" style={{ fontWeight: 400 }}> (آخر شراء)</span>}
                          </span>
                        )}
                      </td>
                    )}
                    <td className="num line-total">{money(Number(l.qty) * Number(l.price), cur)}</td>
                    <td className="line-actions">
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', position: 'relative' }}>
                        {prod && (
                          <button
                            title={pinned ? 'إلغاء التثبيت كبند افتراضي' : `تثبيت — يظهر تلقائياً في كل فاتورة ${kind === 'SALE' ? 'بيع' : 'شراء'} جديدة`}
                            className="btn btn-ghost btn-sm"
                            style={{ opacity: pinned ? 1 : 0.35, fontSize: 15 }}
                            onClick={() => updateProduct.mutate({
                              id: prod.id,
                              dto: kind === 'SALE'
                                ? { pinSale: !pinned, service: !pinned || prod.service }
                                : { pinPurchase: !pinned, service: !pinned || prod.service },
                            })}
                          >📌</button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          title="إضافة ناولون / شاي على الصنف"
                          style={{ fontSize: 17, fontWeight: 800, lineHeight: 1 }}
                          onClick={() => setMenuFor((k) => (k === l._key ? null : l._key))}
                        >⋮</button>
                        {menuFor === l._key && (
                          <div style={{ position: 'absolute', top: '100%', insetInlineEnd: 0, zIndex: 20, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,.12)', padding: 4, display: 'grid', gap: 2, minWidth: 130 }}>
                            <button className="btn btn-ghost btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setLine(i, { showFreight: true }); setMenuFor(null); }}>➕ ناولون</button>
                            <button className="btn btn-ghost btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setLine(i, { showTea: true }); setMenuFor(null); }}>➕ شاي</button>
                          </div>
                        )}
                        <button className="btn btn-danger btn-sm" onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}>×</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ إضافة صنف</button>
          <span className="num" style={{ marginInlineStart: 'auto', fontWeight: 700 }}>إجمالي الأصناف: {money(itemsTotal, cur)}</span>
        </div>

        {/* بنود الشحن — جدول منفصل عن الأصناف، نشاطه شحن، ولا يؤثر على المخزون.
            بتتحصّل من العميل على فاتورة البيع (الإيجار بيتدفع للسائق من كشف السائقين)،
            فمش ظاهرة في فاتورة الشراء إلا لو فاتورة قديمة عليها بنود بالفعل. */}
        {(kind === 'SALE' || charges.length > 0) && (
        <div style={{ margin: '4px 16px 14px', padding: 10, borderRadius: 10, background: 'var(--line-soft)', border: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <b style={{ fontSize: 13 }}>🚛 بنود الشحن</b>
            <span className="muted" style={{ fontSize: 11.5 }}>لا تؤثر على المخزون</span>
            <span style={{ marginInlineStart: 'auto', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(chargeTypes ?? []).map((ct) => (
                <button key={ct.id} type="button" className="btn btn-ghost btn-sm" style={{ fontSize: 12 }}
                  onClick={() => setCharges((cs) => [...cs, blankCharge(ct.id)])}>+ {ct.name}</button>
              ))}
            </span>
          </div>
          {charges.length > 0 ? (
            <div className="tbl-wrap">
              <table>
                <thead><tr>
                  <th>البند</th><th>الكمية</th><th>السعر {isUSD ? '($)' : '(ج.م)'}</th><th>الإجمالي</th><th>البيان</th><th></th>
                </tr></thead>
                <tbody>
                  {charges.map((c, i) => (
                    <tr key={c._key}>
                      <td style={{ minWidth: 130 }}>
                        <select
                          value={c.chargeTypeId}
                          onChange={(e) => setCharge(i, { chargeTypeId: e.target.value })}
                          style={{ width: '100%', padding: '7px 9px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }}
                        >
                          <option value="">اختر البند</option>
                          {(chargeTypes ?? []).map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                          {/* بند مؤرشف على فاتورة قديمة بيفضل ظاهر باسمه */}
                          {c.chargeTypeId && !(chargeTypes ?? []).some((ct) => ct.id === c.chargeTypeId) && (
                            <option value={c.chargeTypeId}>{invoice?.charges?.find((x) => x.chargeType?.id === c.chargeTypeId)?.chargeType?.name ?? 'بند مؤرشف'}</option>
                          )}
                        </select>
                      </td>
                      <td><MoneyInput value={c.qty} onChange={(v) => setCharge(i, { qty: v })} placeholder="1" style={{ width: 70 }} /></td>
                      <td><MoneyInput value={c.price} onChange={(v) => setCharge(i, { price: v })} placeholder="0" style={{ width: 100 }} /></td>
                      <td className="num" style={{ fontWeight: 700 }}>{money(chargeQty(c) * (Number(c.price) || 0), cur)}</td>
                      <td><input value={c.note} onChange={(e) => setCharge(i, { note: e.target.value })} placeholder="اختياري" style={{ width: 140, padding: '7px 9px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }} /></td>
                      <td><button className="btn btn-danger btn-sm" onClick={() => setCharges((cs) => cs.filter((_, idx) => idx !== i))}>×</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 12 }}>لا توجد بنود شحن على هذه الفاتورة</div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: 12 }} onClick={() => setCharges((cs) => [...cs, blankCharge()])}>+ بند شحن</button>
            <span className="num" style={{ marginInlineStart: 'auto', fontWeight: 700 }}>إجمالي بنود الشحن: {money(chargesTotal, cur)}</span>
          </div>
        </div>
        )}

        {!fake && (
        <div className="form-grid">
          <Field label={isUSD ? 'المدفوع نقدًا الآن ($)' : 'المدفوع نقدًا الآن'}>
            {usdCashBlocked ? (
              <div className="muted" style={{ fontSize: 12.5, padding: '10px 0' }}>
                {kind === 'SALE' ? 'تحصيل الدولار يتم في خزنة بالدولار.' : 'الدفع لمورد الدولار يتم عن طريق الوكيل، أو من خزنة بالدولار.'}
              </div>
            ) : (
              <MoneyInput value={paid} onChange={setPaid} placeholder="0.00" />
            )}
          </Field>
          <Field label="حساب الخزنة">
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <div style={{ flex: 1 }}><Combobox options={treasuryOptions} value={treasuryId} onChange={setTreasuryId} /></div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="خصم على الفاتورة"
                style={{ fontSize: 17, fontWeight: 800, lineHeight: 1, padding: '6px 8px' }}
                onClick={() => setShowExtras((s) => !s)}
              >⋮</button>
            </div>
          </Field>
          {showExtras && (
            <Field label={`خصم على الفاتورة${isUSD ? ' ($)' : ' (ج.م)'}`}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <MoneyInput value={discount} onChange={setDiscount} placeholder="0.00" />
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--debit)' }} onClick={() => { setShowExtras(false); setDiscount(''); }}>×</button>
              </div>
            </Field>
          )}
        </div>
        )}

        {(kind === 'SALE' || charges.length > 0) && (
          <div className="num" style={{ padding: '0 16px', fontSize: 13, color: 'var(--ink-soft)' }}>
            الأصناف: {money(itemsTotal, cur)} · بنود الشحن: {money(chargesTotal, cur)}
          </div>
        )}
        <div className="page-title num" style={{ padding: '0 16px' }}>
          {disc > 0 ? <>الإجمالي: {money(total, cur)} · خصم: {money(disc, cur)} · <b>الصافي: {money(netTotal, cur)}</b></> : <>الإجمالي: {money(total, cur)}</>}
        </div>
        <div className="err-text" style={{ padding: '0 16px' }}>{error}</div>
        {(() => {
          // فاتورة شحن فقط (ناولون مثلاً) مسموحة، مع تنبيه حتى لا تُحفظ بدون أصناف بالخطأ
          const hasGoods = lines.some((l) => l.productId && Number(l.qty) > 0);
          const names = [...new Set(
            charges
              .filter((c) => c.chargeTypeId && chargeQty(c) * (Number(c.price) || 0) !== 0)
              .map((c) => (chargeTypes ?? []).find((ct) => ct.id === c.chargeTypeId)?.name ?? 'بند شحن'),
          )];
          if (hasGoods || names.length === 0) return null;
          return (
            <div style={{ padding: '6px 16px', background: '#fff4e0', borderRadius: 8, margin: '0 16px 8px', fontWeight: 700, fontSize: 13, color: '#9a5b00' }}>
              ⚠ الفاتورة بدون أصناف، وفيها {names.length > 1 ? 'البنود' : 'بند'} «{names.join('، ')}» فقط.
            </div>
          );
        })()}
        {kind === 'SALE' && !fake && shortProducts.size > 0 && (wasPending || !isEdit) && (
          <div style={{ padding: '6px 16px', background: 'var(--debit-bg, #fdecea)', borderRadius: 8, margin: '0 16px 8px', fontWeight: 700, fontSize: 13, color: 'var(--debit)' }}>
            بعض الأصناف أكبر من الرصيد المتاح. يمكن حفظ الفاتورة معلقة، وترحيلها عند توفر الرصيد.
          </div>
        )}
        <div className="toolbar" style={{ padding: 16 }}>
          {wasPending ? (
            <>
              <button className="btn btn-primary" onClick={() => save('post')} disabled={isPending} title="تتسجل في الحساب والخزنة والمخزن. يتطلب رصيداً فعلياً في المخزن">
                {isPending ? '...' : 'حفظ وترحيل'}
              </button>
              <button className="btn btn-ghost" onClick={() => save('normal')} disabled={isPending}>حفظ (تبقى معلقة)</button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => save('normal')} disabled={isPending}>
              {isPending ? '...' : isEdit ? 'حفظ التعديلات' : 'حفظ الفاتورة'}
            </button>
          )}
          {kind === 'SALE' && !isEdit && !fake && (
            <button className="btn btn-ghost" onClick={() => save('pending')} disabled={isPending} title="تُحفظ بدون أي تأثير على الحساب أو الخزنة أو المخزن حتى ترحيلها">
              حفظ معلقة
            </button>
          )}
          {onMinimize && <button className="btn btn-ghost" onClick={handleMinimize}>🗕 تصغير</button>}
          <button className="btn btn-ghost" onClick={handleClose}>إلغاء</button>
        </div>
      </div>
    </>
  );
}
