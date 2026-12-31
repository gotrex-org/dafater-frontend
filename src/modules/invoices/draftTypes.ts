import type { Invoice, InvoiceKind } from './dtos';

// حالة محرر الفاتورة كبيانات قابلة للحفظ: منها تُحفظ المسودة، وبها يُفتح المحرر من فاتورة
// أو من مسودة، وبمقارنتها يُعرف هل تغيّر شيء.
export interface InvoiceDraftLine {
  productId: string;
  qty: string;
  price: string;
  bnd?: boolean;
  /** سطر صنف مثبت نزل تلقائياً: بدون كمية يُترك ولا يُعتبر ناقصاً */
  auto?: boolean;
  freight?: string;
  freightBy?: 'treasury' | 'contractor';
  freightTreasuryId?: string;
  freightContractorId?: string;
  freightPaid?: string;
  freightNote?: string;
  tea?: string;
  teaTreasuryId?: string;
  teaNote?: string;
  commQty?: string;
  commPrice?: string;
  commPartyId?: string;
}

export interface InvoiceDraftCharge {
  chargeTypeId: string;
  qty: string;
  price: string;
  note?: string;
  manifestId?: string;
}

export interface InvoiceDraftState {
  no: string;
  date: string;
  partyId: string;
  directSale: boolean;
  warehouseId: string;
  treasuryId: string;
  paid: string;
  discount: string;
  fake: boolean;
  note: string;
  lines: InvoiceDraftLine[];
  charges: InvoiceDraftCharge[];
}

export interface InvoiceDraft { kind: InvoiceKind; state: InvoiceDraftState }

const text = (n?: number | null) => (n ? String(n) : '');

export function invoiceToState(inv: Invoice): InvoiceDraftState {
  return {
    no: inv.no,
    date: inv.date.slice(0, 10),
    partyId: inv.party?.id ?? '',
    directSale: false,
    warehouseId: inv.warehouse?.id ?? '',
    treasuryId: inv.treasury?.id ?? '',
    paid: text(inv.paid),
    discount: text(inv.discount),
    fake: inv.fake ?? false,
    note: inv.note ?? '',
    lines: inv.items.map((it) => ({
      productId: it.productId, qty: String(it.qty), price: String(it.price),
      freight: text(it.freight), freightTreasuryId: it.freightTreasury?.id ?? '', freightNote: it.freightNote ?? '',
      freightBy: it.freightContractor ? 'contractor' : 'treasury', freightContractorId: it.freightContractor?.id ?? '', freightPaid: text(it.freightPaid),
      tea: text(it.tea), teaTreasuryId: it.teaTreasury?.id ?? '', teaNote: it.teaNote ?? '',
      commQty: text(it.commissionQty), commPrice: text(it.commissionPrice), commPartyId: it.commissionParty?.id ?? '',
    })),
    charges: (inv.charges ?? []).map((c) => ({
      chargeTypeId: c.chargeType?.id ?? '', qty: String(c.qty), price: String(c.price), note: c.note ?? '', manifestId: c.manifest?.id,
    })),
  };
}

/** بصمة الفاتورة كما هي على السيرفر، لمعرفة هل تغيّرت بعد حفظ مسودة تعديلها. */
export const invoiceBase = (inv: Invoice) => JSON.stringify([invoiceToState(inv), !!inv.pending]);
