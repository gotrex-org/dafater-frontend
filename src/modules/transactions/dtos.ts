export type EntryType = 'collect' | 'paySupplier' | 'expense' | 'cash' | 'transfer' | 'adjust' | 'unknownCollect' | 'deposit' | 'withdraw' | 'partyTransfer';

export type CashDir = 'out' | 'in';
export type CashTarget = 'client' | 'supplier' | 'warehouse' | 'external' | 'goods' | 'settlement' | 'account' | 'custody' | 'shipping' | 'loading' | 'cartons';
export type GoodsMode = 'invoices' | 'products' | 'count';
export interface GoodsItem { productId: string; count?: number }

/** آخر ما استخدمه المستخدم في الإدخال اليومي، الأحدث أولاً */
export interface RecentChoices { targets: string[]; categories: string[]; treasuries: string[] }

export interface PendingCollection {
  id: string;
  date: string;
  cashIn: number;
  expAmt?: number; // رسوم نقل مخزّنة وقت التحصيل (تُطبّق عند الترحيل)
  note?: string | null;
  treasury?: { name: string } | null;
}

export interface PostEntryDto {
  type: EntryType;
  date: string;
  amount: number;
  partyId?: string;
  partyId2?: string;
  treasuryId?: string;
  treasuryId2?: string;
  categoryId?: string;
  warehouseId?: string;
  cashDir?: CashDir;
  cashTarget?: CashTarget;
  holderName?: string;
  custodyDest?: 'treasury' | 'client' | 'category';
  goodsMode?: GoodsMode;
  invoiceIds?: string[];
  goodsItems?: GoodsItem[];
  rate?: number;
  amount2?: number;
  direction?: 'debit' | 'credit';
  transferFee?: number;
  note?: string;
  clientNote?: string; // ملاحظة تظهر للعميل في بوابته بدل "استلام نقدية"
  freightInvoiceId?: string;
  freightProductId?: string;
  // مصروف مربوط بعربية (تحميل/شفتنة) — يظهر في تكاليف الشحن في كشفها
  manifestId?: string;
  /** جهة «شحن»: نوع مصروف العربية */
  shipKind?: 'LOADING' | 'SHIFTING' | 'EVICTION' | 'OTHER';
}

/** صنف في فاتورة شراء، لتحميل الناولون الداخلي عليه */
export interface FreightLine {
  invoiceId: string;
  invoiceNo: string;
  date: string;
  supplierName: string;
  productId: string;
  productName: string;
  unit?: string | null;
  qty: number;
}

export interface Transaction {
  id: string;
  date: string;
  type: string;
  note?: string | null;
  debit: number;
  credit: number;
  cashIn?: number;
  cashOut?: number;
  party?: { id: string; name: string } | null;
  treasury?: { id: string; name: string } | null;
  invoiceId?: string | null; // serialized to the invoice's public uid when linked
  dealId?: string | null;
  createdBy?: { name: string } | null; // the user who recorded this movement
}

export interface UpdateTransactionDto {
  date?: string;
  amount?: number;
  note?: string;
  clientNote?: string; // '' = امسحها ورجّع العميل لـ "استلام نقدية"
  partyId?: string;
  treasuryId?: string;
}
