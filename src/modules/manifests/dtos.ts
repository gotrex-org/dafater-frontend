export interface ManifestItem {
  id?: string;
  name: string;
  qty: number;
}

/**
 * نوع خروج البضاعة — هو اللي بيحدد السلسلة بتكمل ولا لأ:
 *   OURS          خروج من المخزن → ليها كشف سائق وتخليص وجمارك
 *   CLIENT_OFFICE مكتب شحن → اسم المكتب بس (shippingOffice)
 * (قيم الـ enum في الداتابيز سايبينها زي ما هي — التسمية اللي بتتغيّر.)
 */
export type VehicleSource = 'OURS' | 'CLIENT_OFFICE';

export const VEHICLE_SOURCE_LABEL: Record<VehicleSource, string> = {
  OURS: 'خروج من المخزن',
  CLIENT_OFFICE: 'مكتب شحن',
};

export type ShiftMode = 'AUTO' | 'MANUAL' | 'NONE';

/** تحميل وشفتنة العربية من كشفها */
export interface ManifestCosts {
  loadingAmount?: number;
  /** AUTO يتبع بند الشفتنة في الفاتورة · MANUAL عدد مكتوب · NONE بدون شفتنة */
  shiftMode?: ShiftMode;
  shiftCartons?: number;
  shiftPrice?: number;
  shiftLabor?: number;
}

/** شفتنة الفاتورة للعربية وآخر أسعار — GET /manifests/shift-preview */
export interface ShiftPreview { qty: number; total: number; usedElsewhere: number; cartons: number; price: number; labor: number }

export interface Manifest {
  id: string;
  no: string;
  date: string;
  clientName: string;
  vehicleNo?: string | null;
  /** مسمّى العربية (عربية الزيتون / عربية ديدي) */
  vehicleLabel?: string | null;
  trailerNo?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  driverNID?: string | null;
  clearingAgent?: string | null;
  vehicleSource: VehicleSource;
  /** اسم مكتب الشحن — لما تكون العربية من عند العميل */
  shippingOffice?: string | null;
  note?: string | null;
  loadingAmount?: number | null;
  shiftMode?: ShiftMode | null;
  shiftCartons?: number;
  shiftPrice?: number | null;
  shiftLabor?: number | null;
  items: ManifestItem[];
  /** رحلة السائق المربوطة — GET /manifests/:id بيرجّع بياناتها والناولون المتفق عليه */
  driverTrips?: {
    id?: string; uid?: string; arrivalDate?: string | null; driverName?: string | null;
    vehicleNo?: string | null; trailerNo?: string | null; vehicleLabel?: string | null;
    departureDate?: string; agreedFreight?: number;
  }[];
  /** إجمالي الجمارك على الكشف + مخلّصه — بييجي من GET /manifests/:id */
  clearance?: { total: number; agent?: { uid: string; name: string } | null } | null;
  /** الفاتورة المرتبطة — وجودها هو اللي بيخلّي العربية تظهر كتاب جوّه الفاتورة */
  invoice?: { id: string; no: string; date: string; kind: 'SALE' | 'PURCHASE' } | null;
  /** أو عملية بيع خارجي مربوطة بدل الفاتورة */
  deal?: { id: string; no: string; date: string } | null;
}

/** مستند مربوط بعربية أو رحلة أخرى، و`by` مكان ربطه. المستند يُربط مرة واحدة. */
export interface LinkedDoc { docId: string; type: 'invoice' | 'deal'; by: string }

export interface CreateManifestDto extends ManifestCosts {
  no?: string;
  /** ربط العربية بفاتورة — بتخلّيها تظهر كتاب جوّه الفاتورة (ManifestTabs) */
  invoiceId?: string;
  /** أو ربط بعملية بيع خارجي */
  dealId?: string;
  date: string;
  clientName: string;
  vehicleNo?: string;
  vehicleLabel?: string;
  trailerNo?: string;
  driverName?: string;
  driverPhone?: string;
  driverNID?: string;
  clearingAgent?: string;
  vehicleSource?: VehicleSource;
  shippingOffice?: string;
  note?: string;
  items: ManifestItem[];
}

export interface UpdateManifestDto extends ManifestCosts {
  date?: string;
  clientName?: string;
  /** ربط بفاتورة — سلسلة فاضية معناها فك الربط */
  invoiceId?: string;
  /** ربط بعملية بيع خارجي — سلسلة فاضية معناها فك الربط */
  dealId?: string;
  vehicleNo?: string;
  vehicleLabel?: string;
  trailerNo?: string;
  driverName?: string;
  driverPhone?: string;
  driverNID?: string;
  clearingAgent?: string;
  vehicleSource?: VehicleSource;
  shippingOffice?: string;
  note?: string;
  items?: ManifestItem[];
}

/** سطر إيراد (بند شحن على فاتورة) في تكاليف الشحن للعربية */
export interface VehicleRevenueLine {
  id: string; name: string; qty: number; price: number; total: number;
  note: string | null; invoiceNo: string | null;
}

/** قسم «تكاليف الشحن» في كشف العربية — GET /manifests/:id/shipping */
export interface VehicleShipping {
  id: string;
  no: string;
  date: string;
  clientName: string;
  vehicleNo?: string | null;
  trailerNo?: string | null;
  vehicleLabel?: string | null;
  driverName?: string | null;
  vehicleSource: VehicleSource;
  invoice: { id: string; no: string; kind: 'SALE' | 'PURCHASE'; currency: 'EGP' | 'USD' } | null;
  /** عملية البيع الخارجي المربوطة بدل الفاتورة */
  deal: { id: string; no: string } | null;
  revenue: VehicleRevenueLine[];
  revenueTotal: number;
  /** بنود على فاتورة العربية غير مربوطة بعربية (الفاتورة عليها أكثر من عربية) */
  unassignedCharges: VehicleRevenueLine[];
  rent: { total: number; lines: { id: string; driverName: string; amount: number; departureDate: string; arrivalDate: string | null }[] };
  customs: { total: number; lines: { id: string; date: string; amount: number; office: { id: string; name: string } | null; note: string | null }[] };
  vehicleExpenses: {
    total: number;
    lines: { id: string; date: string; category: string | null; amount: number; note: string | null; treasury: string | null }[];
    byCategory: { name: string; total: number }[];
  };
  /** ناولون فاتورة البيع المربوطة — نصيب العربية منه (shared = الفاتورة على أكثر من عربية) */
  freight: { total: number; shared: boolean; lines: { id: string; date: string; amount: number; note: string | null; treasury: string | null; invoiceNo: string }[] };
  otherExpenses: { total: number; lines: { id: string; date: string; category: string | null; amount: number; note: string | null; treasury: string | null }[] };
  costs: number;
  profit: number;
}

/** صفحة «الشحن»: نوع مصروف العربية من صرف النقدية */
export type ShipKind = 'LOADING' | 'SHIFTING' | 'EVICTION' | 'OTHER';
export const SHIP_KIND_LABEL: Record<ShipKind, string> = { LOADING: 'تحميل', SHIFTING: 'شفتنة', EVICTION: 'تطريد', OTHER: 'مصاريف' };

export interface ShippingCellLine {
  id: string;
  date?: string;
  amount: number;
  note?: string | null;
  treasury?: string | null;
  category?: string | null;
  /** ناولون: اسم السائق في كشف السائقين */
  driverName?: string;
  /** جمرك: مكتب التخليص */
  office?: { id: string; name: string } | null;
  /** ناولون فاتورة البيع يتعدّل من الفاتورة، والتحميل والشفتنة (auto) من كشف العربية */
  auto?: boolean;
  readOnly?: boolean;
}
export interface ShippingCell { total: number; lines: ShippingCellLine[] }
export interface ShippingGridRow {
  id: string; no: string; date: string; clientName: string;
  vehicleNo: string | null; trailerNo: string | null; vehicleLabel: string | null; driverName: string | null;
  invoice: { id: string; no: string } | null;
  deal: { id: string; no: string } | null;
  revenue: number;
  freight: ShippingCell; customs: ShippingCell;
  loading: ShippingCell; shifting: ShippingCell; eviction: ShippingCell; other: ShippingCell;
  costs: number; profit: number;
}
export interface ShippingExpenseDto { shipKind: ShipKind; amount: number; date: string; treasuryId?: string; onAccount?: boolean; note?: string }

/** حساب «العمالة»: التحميل والشفتنة له والسداد عليه، والرصيد = المتبقي للسداد. */
export interface LoadingRow {
  id: string; date: string; type: string; note: string | null;
  kind: 'LOADING' | 'SHIFTING' | 'PAYMENT' | 'OTHER';
  /** مبني من كشف العربية — يتعدّل منه */
  auto: boolean;
  credit: number; debit: number; balance: number;
  treasury: string | null;
  manifest: { uid: string; no: string; vehicleNo: string | null; trailerNo: string | null; vehicleLabel: string | null; clientName: string; shiftCartons: number; items: { name: string; qty: number }[] } | null;
}
export interface LoadingStatement {
  account: { id: string; name: string };
  opening: number; loaded: number; paid: number; closing: number; balance: number;
  rows: LoadingRow[];
}
/** «رصيد الكراتين»: المسجّل يزيده وشفتنة العربيات تُخصم منه */
export interface CartonsRow {
  id: string; date: string; type: string; note: string | null;
  kind: 'TOPUP' | 'SHIFTING' | 'OTHER';
  added: number; used: number; balance: number;
  treasury: string | null; payer: string | null;
  manifest: { uid: string; no: string; vehicleNo: string | null; trailerNo: string | null; vehicleLabel: string | null; clientName: string; shiftCartons: number; shiftPrice: number | null } | null;
}
export interface CartonsStatement {
  account: { id: string; name: string };
  price: number; opening: number; added: number; used: number; closing: number; balance: number;
  rows: CartonsRow[];
}
export interface CartonsTopupDto { amount: number; date: string; treasuryId?: string; partyId?: string; note?: string }
export interface LoadingPaymentDto { amount: number; date: string; treasuryId: string; note?: string }
