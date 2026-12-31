/**
 * تاب «تصفية» — أنواع الـ API.
 * الحسبة كلها على السيرفر (SettlementService)، والواجهة بتعرض بس.
 *
 * ملحوظة تسمية: الكود بيسمّي الكيان `partner`، لكن كل اللي بيبان للمستخدم
 * هو اسم الشخص نفسه (مازن…) — مفيش كلمة «شريك» في الواجهة.
 */

/** CAPITAL = برأس المال · FIXED = تصفية ثابتة (مبلغ للوحدة) */
export type ShareBasis = 'CAPITAL' | 'FIXED';

export interface Partner {
  id: string;
  name: string;
  shareBasis: ShareBasis;
  /** رأس المال الافتتاحي — بسط معادلة النسبة في CAPITAL */
  capital: number;
  /** مصروف تشغيل لكل كرتونة. 0 = مفيش خصم. */
  cartonExpense: number;
  /** تصفية الشحن (خيار مع أي طريقة): عربيات بمبلغ نقدي لكل عربية، زي الأصناف */
  shippingEnabled: boolean;
  active: boolean;
  note: string | null;
  /** الموردين اللي أصنافهم بتتحسب له. فاضية = كل أصناف الفاتورة. */
  suppliers: { id: string; name: string; currency: 'EGP' | 'USD' }[];
  user: { id: string; name: string; username: string | null } | null;
}

/** سطر صنف جوّه عربية. سعر الشراء `null` = الصنف مش متسعّر في قايمة أسبوعه. */
export interface VehicleLine {
  id: string;
  productId: string;
  productName: string;
  unit?: string | null;
  qty: number;
  /** `null` لو الفاتورة بالدولار ومفيش سعر صرف */
  salePrice: number | null;
  purchasePrice: number | null;
  capital: number | null;
  profit: number | null;
  weekId: string | null;
  weekStart: string | null;
  weekEnd: string | null;
  /** السعر جاي من أسبوع مفروض على الصنف، مش أسبوع تاريخ الفاتورة */
  weekForced: boolean;
}

export interface Vehicle {
  id: string;           // uid فاتورة البيع
  selected: boolean;
  invoiceNo: string;
  date: string;
  hidden: boolean;
  clientName: string;
  currency: 'EGP' | 'USD';
  exchangeRate?: number | null;
  /** فاتورة بالدولار من غير سعر صرف — الربح والنصيب مش محسوبين */
  needsRate: boolean;
  /** تاريخ الفاتورة خارج كل فترات قوائم الأسعار */
  noPricePeriod: boolean;
  /** رأس + مقطورة من كشف العربية */
  vehicleNo: string | null;
  vehicleLabel: string | null;
  manifestNo: string | null;
  capital: number;
  cartons: number;
  cartonsOverridden: boolean;
  opExpense: number;
  /** رأس مال الاسم في تاريخ هذه الفاتورة — بسط معادلة النسبة */
  ownCapital: number;
  percent: number;
  grossProfit: number | null;
  profit: number | null;
  share: number | null;
  note: string | null;
  itemCount: number;
  unpricedCount: number;
  /** فيها صنف بدون سعر — الفاتورة كلها غير محسوبة حتى تُسعَّر */
  needsPricing: boolean;
  warnings: string[];
}

export interface VehicleDetail extends Vehicle {
  lines: VehicleLine[];
}

export interface SupplierDeposit {
  id: string;
  date: string;
  amount: number;
  /** سعر الإيداع المختوم وقت التوريد */
  depositRate: number;
  egpValue: number;
  agentName: string | null;
  note?: string | null;
}

export interface SupplierInvoiceRow {
  id: string;
  no: string;
  date: string;
  net: number;
  currency: 'EGP' | 'USD';
  exchangeRate?: number | null;
}

/** حساب المورد: الإيداعات رصيد عام بتتخصم منه الفواتير. */
export interface SupplierAccount {
  party: { id: string; name: string; currency: 'EGP' | 'USD' };
  depositsTotal: number;
  invoicesTotal: number;
  /** الإيداعات − الفواتير */
  balance: number;
  /** رصيد الطرف الكامل في كشف الحساب — بيختلف لو فيه حركات تانية عليه */
  ledgerBalance: number;
  /** توجد فواتير بعملة غير الدولار بدون سعر صرف — مستبعدة من الطرح */
  mixedCurrency: boolean;
  unconvertedInvoices: number;
  deposits: SupplierDeposit[];
  invoices: SupplierInvoiceRow[];
}

/** إجماليات التصفية برأس المال. `null` في طريقة التصفية الثابتة. */
export interface CapitalTotals {
  /** رأس المال الحالي = الافتتاحي + الإضافات − النقص */
  partnerCapital: number;
  openingCapital: number;
  share: number;
  profit: number;
  capital: number;
  sales: number;
  vehicles: number;
  /** فواتير محتاجة سعر صرف قبل ما تتحسب */
  needsRate: number;
  /** فواتير فيها صنف بدون سعر — كلها خارج الإجماليات حتى تُسعَّر */
  needsPricing: number;
  /** نصيب الفواتير ونصيب العربيات — الإجمالي share مجموعهم */
  invoiceShare: number;
  truckShare: number;
  trucks: number;
  trucksNotComputed: number;
}

/** إجماليات التصفية الثابتة. `null` في التصفية برأس المال. */
export interface FixedTotals {
  /** رأس المال الحالي */
  capital: number;
  due: number;
  qty: number;
  /** عدد الأصناف الموافق عليها */
  items: number;
  /** أصناف موافق عليها من غير مبلغ للوحدة أو نسبة، فمستحقها مش محسوب */
  needsAmount: number;
  /** أضافها صاحب الاسم وتنتظر موافقة المالك */
  pending: number;
  /** مسعّر ولسه مااترحّلش لكشف الحساب */
  unposted: number;
  unpostedCount: number;
}

export interface SettlementOverview {
  partner: Partner;
  totals: CapitalTotals | null;
  fixedTotals: FixedTotals | null;
  /** تصفية شحن فقط */
  shippingTotals?: ShippingTotals | null;
  shipping?: ShippingVehicle[];
  /** الأصناف ومستحق كل صنف — في التصفية الثابتة فقط */
  fixed: FixedItem[] | null;
  supplierAccount: SupplierAccount | null;
  vehicles: Vehicle[];
  trucks: Truck[];
}

export interface PriceListItem {
  id: string;
  productId: string;
  productName: string;
  unit?: string | null;
  price: number;
}

export interface PriceList {
  id: string;
  supplier: { id: string; name: string };
  weekStart: string;
  weekEnd: string;
  note: string | null;
  itemCount: number;
  /** أحدث قايمة — دي الوحيدة اللي غير المالك مسموح له يعدّلها */
  latest: boolean;
  items: PriceListItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SupplierProduct {
  id: string;
  name: string;
  unit: string | null;
  hidden: boolean;
  /** بالجنيه. `null` = فاتورة الشراء بالدولار ومفيش سعر صرف، فمفيش مقترح */
  lastPurchasePrice: number | null;
  lastPurchaseCurrency: 'EGP' | 'USD';
  lastListPrice: number | null;
}

export interface PriceListItemInput {
  productId: string;
  price: number;
}

export interface CreatePriceListDto {
  /** مطلوب لو الاسم مربوط بأكتر من مورد */
  supplierId?: string;
  weekStart: string;
  weekEnd: string;
  note?: string;
  items: PriceListItemInput[];
}

export interface UpdatePriceListDto {
  weekStart?: string;
  weekEnd?: string;
  note?: string;
  /** بتـ upsert المبعوت بس — الأصناف التانية في القايمة بتفضل زي ما هي */
  items?: PriceListItemInput[];
  removeProductIds?: string[];
}

export interface UpdateVehicleDto {
  cartons?: number | null;
  note?: string;
}

export interface PartnerUpsertDto {
  name?: string;
  shareBasis?: ShareBasis;
  capital?: number;
  cartonExpense?: number;
  shippingEnabled?: boolean;
  /** قايمة فاضية = كل الأصناف */
  supplierIds?: string[];
  userId?: string | null;
  active?: boolean;
  note?: string;
}

/** (فاتورة شراء، صنف، كمية) — لإضافة صنف للتصفية الثابتة. */
export interface ItemRef {
  /** uid المستند: فاتورة شراء، أو بيع خارجي لو `kind = 'deal'` */
  invoiceId: string;
  productId: string;
  kind?: 'invoice' | 'deal';
  /** كمية معينة من الصنف عند الإضافة — بدونها كل الباقي */
  qty?: number;
}

/**
 * صنف من فاتورة شراء في التصفية الثابتة:
 * الكمية × المبلغ للوحدة، أو القيمة × النسبة = المستحق.
 */
export interface FixedItem extends ItemRef {
  id: string;
  kind: 'invoice' | 'deal';
  /** false = أضافه صاحب الاسم وينتظر موافقة المالك، فلا يدخل الحساب */
  approved: boolean;
  /** اتكتب له مبلغ أو نسبة → في الأرشيف */
  priced: boolean;
  /** اترحّل لكشف الحساب — في الأرشيف وقيمه مثبّتة، ومايترحّلش تاني */
  posted: boolean;
  posting: { id: string; no: number; date: string } | null;
  /** سعر شراء الوحدة بالجنيه (للمدير فقط) */
  unitPrice: number | null;
  invoiceNo: string;
  date: string;
  supplierName: string;
  /** مين سجّل المستند (اللي اشترى) */
  buyer: string | null;
  currency: 'EGP' | 'USD';
  productName: string;
  unit: string | null;
  /** الكمية المحسوبة: المختارة، أو كل كمية الصنف في الفاتورة */
  qty: number;
  /** كمية الصنف في المستند كله */
  docQty: number;
  /** جزء من كمية المستند مش كلها */
  partial: boolean;
  /** أقصى كمية لهذا الجزء: كمية المستند ناقص باقي الأجزاء */
  maxQty: number;
  /** قيمة الكمية بالجنيه — أساس النسبة. `null` = فاتورة دولار غير مسعّرة */
  value: number | null;
  /** المبلغ للوحدة. `null` = مكتوبش بعد، فالمستحق مش محسوب. */
  rate: number | null;
  /** بديل للمبلغ للوحدة: نسبة من قيمة الصنف */
  percent: number | null;
  amount: number | null;
}

/** المبلغ للوحدة أو النسبة — واحد منهم. */
export type ItemRate = { rate: number } | { percent: number };

/** نتيجة «اختيار الأصناف»: فاتورة شراء والأصناف المطابقة للبحث فيها. */
/** ترحيل لكشف الحساب بأصنافه — زي الفاتورة. */
export interface PostingDetail {
  id: string;
  no: number;
  date: string;
  note: string | null;
  total: number;
  items: FixedItem[];
  /** عربيات الشحن في الترحيل */
  vehicles?: ShippingVehicle[];
}

export interface ItemSearchInvoice {
  kind: 'invoice' | 'deal';
  invoiceId: string;
  invoiceNo: string;
  date: string;
  supplierName: string;
  /** مين سجّل المستند (اللي اشترى) */
  buyer: string | null;
  items: {
    productId: string;
    productName: string;
    unit: string | null;
    qty: number;
    /** الباقي المتاح للاختيار */
    left: number;
    /** الأجزاء المختارة لهذا الاسم — كل كمية صنف لوحده */
    picks: { id: string; qty: number; approved: boolean; posted: boolean }[];
  }[];
}

/** حركة إضافة أو نقص على رأس المال القديم. المبلغ الموجب إضافة والسالب نقص. */
export interface CapitalMovement {
  id: string;
  date: string;
  amount: number;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface CapitalState {
  /** رأس المال المكتوب في الإعدادات */
  opening: number;
  /** مجموع الإضافات والنقص */
  movements: number;
  current: number;
  entries: CapitalMovement[];
}

export interface CapitalMovementInput {
  date: string;
  amount: number;
  note?: string;
  /** التصفية الثابتة: الخزنة، أو `settle` = تسوية على حسابه من غير خزنة */
  treasuryId?: string;
  settle?: boolean;
}

/**
 * سطر في كشف الحساب: مستحق (`DUE`)، أو دفعة تسلّمها (`PAYMENT` بمبلغ سالب)، أو
 * رأس مال في التصفية الثابتة (`CAPITAL`)، ومن أين جاء، والرصيد التراكمي.
 */
export interface StatementEntry {
  /** uid الدفعة — `null` في سطر المستحق */
  id: string | null;
  kind: 'CAPITAL' | 'DUE' | 'PAYMENT';
  /** سطر من حركات رأس المال — حذفه من رأس المال */
  capital?: boolean;
  /** سطر ترحيل — `id` هو الترحيل، وبالضغط عليه تظهر أصنافه */
  posting?: boolean;
  date: string;
  label: string;
  source: string;
  amount: number;
  balance: number;
}

export interface Statement {
  partner: Partner;
  /** رأس المال الحالي (الافتتاحي + الإضافات − النقص) */
  capital: number;
  /** إجمالي المستحق من الفواتير المحسوبة */
  dues: number;
  /** إجمالي ما تسلّمه */
  paid: number;
  /** الرصيد له: ثابتة = رأس المال + المستحق − المسحوب، برأس المال = المستحق − المدفوع */
  total: number;
  entries: StatementEntry[];
}

/** تقرير التصفيات: سطر لكل اسم بنفس أرقام كشف حسابه. */
export interface SettlementReportRow {
  id: string;
  name: string;
  shareBasis: ShareBasis;
  active: boolean;
  capital: number;
  dues: number;
  paid: number;
  balance: number;
}

export interface SettlementReport {
  rows: SettlementReportRow[];
  totals: { capital: number; dues: number; paid: number; balance: number };
}

/** دفعة تسلّمها الاسم من مستحقه. */
export interface PartnerPayment {
  id: string;
  date: string;
  amount: number;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface PaymentsState {
  total: number;
  entries: PartnerPayment[];
}

export interface PaymentInput {
  date: string;
  amount: number;
  note?: string;
  /** التصفية الثابتة: الخزنة اللي السحب خارج منها (إجبارية هناك) */
  treasuryId?: string;
}

/** عربية (فاتورة شراء) في التصفية برأس المال — صف الجدول. */
export interface Truck {
  id: string;
  invoiceNo: string;
  date: string;
  supplierName: string;
  currency: string;
  vehicleNo: string | null;
  vehicleLabel: string | null;
  manifestNo: string | null;
  note: string | null;
  /** تمن بضاعة العربية بالجنيه */
  capital: number;
  /** رأس ماله وقت شراء العربية */
  ownCapital: number;
  percent: number;
  qty: number;
  soldQty: number;
  leftQty: number;
  /** null = العربية غير محسوبة (دولار غير مسعّر، أو فاتورة وهمية) */
  profit: number | null;
  share: number | null;
  computable: boolean;
  priceDiffs: { productName: string; prevPrice: number; unitPrice: number; prevInvoiceNo: string | null }[];
  warnings: string[];
  salesCount: number;
}

export interface TruckProduct {
  productId: string;
  productName: string;
  unit: string | null;
  qty: number;
  unitPrice: number | null;
  capital: number | null;
  sold: number;
  left: number;
  prevPrice: number | null;
  prevInvoiceNo: string | null;
  /** مستحق التصفية الثابتة للوحدة على الصنف في هذه الفاتورة — يُخصم من الربح */
  fixedPerUnit: number;
}

export interface TruckSale {
  invoiceId: string;
  invoiceNo: string;
  date: string;
  clientName: string;
  productName: string;
  qty: number;
  salePrice: number | null;
  unitPrice: number | null;
  revenue: number | null;
  cost: number | null;
  /** مستحق التصفية الثابتة المرحّل على هذه الكمية */
  fixedDue: number;
  opExpense: number;
  profit: number | null;
  splitNote: string | null;
  countedElsewhere: boolean;
}

export interface TruckDetail extends Omit<Truck, 'salesCount'> {
  products: TruckProduct[];
  sales: TruckSale[];
  saleShares: { invoiceId: string; invoiceNo: string; date: string; profit: number; share: number }[];
}

/** فاتورة شراء للاختيار كعربية. القيمة بعملة الفاتورة. */
export interface TruckCandidate {
  id: string;
  invoiceNo: string;
  date: string;
  supplierName: string;
  currency: string;
  vehicleNo: string | null;
  vehicleLabel: string | null;
  manifestNo: string | null;
  qty: number;
  value: number;
  selected: boolean;
}

// ------------------------------ تصفية الشحن ------------------------------

/**
 * عربية (كشف عربية) في تصفية الشحن — زي الصنف في التصفية الثابتة: اختيار، موافقة
 * المالك بكتابة المبلغ النقدي، ثم ترحيل لكشف الحساب.
 */
export interface ShippingVehicle {
  /** uid كشف العربية */
  id: string;
  no: string;
  date: string;
  vehicleNo: string | null;
  trailerNo: string | null;
  vehicleLabel: string | null;
  driverName: string | null;
  clientName: string | null;
  invoiceNo: string | null;
  approved: boolean;
  /** اتكتب لها مبلغ — جاهزة للترحيل */
  priced: boolean;
  posted: boolean;
  posting: { id: string; no: number; date: string } | null;
  /** المبلغ النقدي للعربية (المرحّل مثبّت) */
  amount: number | null;
  /** ربح العربية من كشفها — للمالك بس، للمعلومة */
  profit: number | null;
}

/** كشف عربية في «اختيار عربيات الشحن». */
export interface ShippingCandidate {
  id: string;
  no: string;
  date: string;
  vehicleNo: string | null;
  trailerNo: string | null;
  vehicleLabel: string | null;
  driverName: string | null;
  clientName: string | null;
  invoiceNo: string | null;
  selected: boolean;
  approved: boolean;
  profit: number | null;
}

export interface ShippingTotals {
  /** المرحّل لكشف الحساب */
  due: number;
  unposted: number;
  unpostedCount: number;
  vehicles: number;
  needsAmount: number;
  pending: number;
}
