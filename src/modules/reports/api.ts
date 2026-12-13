import { api } from '@/lib/api';

export interface TopProduct { id: string; name: string; unit: string | null; qty: number; revenue: number; }
export interface TopParty { id: string; name: string; total: number; count: number; }
export interface PeriodStat { month?: string; day?: string; total: number; count: number; }
export interface Busiest {
  months: { month: string; total: number; count: number }[];
  weekdays: { day: string; total: number; count: number }[];
  peakMonth: { month: string; total: number; count: number } | null;
  peakDay: { day: string; total: number; count: number } | null;
}
// أرقام التجارة (بضاعة) بس — بنود الخدمات (ناولون/تحميل…) بتروح لتقرير الشحن.
export interface ReportSummary {
  sales: number; purchases: number; salesCount: number; purchasesCount: number;
  salesReturns: number; purchaseReturns: number; netSales: number; grossProfit: number;
  addedCosts: number;       // ناولون داخلي + شاي على بنود الشراء
  landedPurchases: number;  // المشتريات + التكاليف المضافة = تكلفتك الحقيقية
  services: { collected: number; paid: number };
}
type NameTotal = { name: string; total: number };

// تقرير الشحن: إيرادات البنود − تكاليف العربيات − مصاريف المخزن.
export interface ShippingSummary {
  income: { charges: NameTotal[]; chargesTotal: number; truckDelay: number; truckWeightDiff: number };
  incomeTotal: number;
  vehicleCosts: {
    rent: number; customs: number;
    loading: NameTotal[]; loadingTotal: number;   // التحميل والشفتنة (وأي بند مربوط بعربية)
    driverExtras: number;                          // عطلة وفرق وزن وشاي السائقين
    invoiceFreight: number;                        // ناولون فواتير البيع المربوطة بعربية
    purchaseCharges: NameTotal[]; purchaseChargesTotal: number;
  };
  vehicleCostsTotal: number;
  warehouseExpenses: NameTotal[];
  warehouseTotal: number;
  trips: number;
  profit: number;
}

// تقرير التجارة: مبيعات الأصناف، تكلفتها، ربح التجارة، والمخزون.
export interface TradeReport {
  sales: number; salesDiscount: number; salesReturns: number; netSales: number; salesCount: number;
  cost: number; goodsExpenses?: number; grossProfit: number;
  /** ناولون وشاي فواتير البيع غير المربوطة بعربية، والعمولات، والخصم المنفصل */
  saleFreight?: number; commissions?: number; discountsEarned?: number; discountsGiven?: number;
  expenses: number; expensesByCategory: NameTotal[];
  netProfit: number; purchases: number;
  /** عمليات بيع خارجي من مورد بالدولار بدون سعر صرف — خارج التقرير */
  dealsWithoutRate?: number;
  /** فواتير بيع فيها أصناف لسه ما اتشرتش — مكسبها يتحسب بعد الشراء */
  salesAwaitingPurchase?: number;
  /** عجز وزيادة المخزن وفرق مرتجعات الشراء — موجب = مكسب */
  stockAdjustments?: number; purchaseReturnsDiff?: number; unpricedAdjustments?: number;
  products: { id: string; name: string; unit: string | null; qty: number; sales: number; cost: number; profit: number }[];
  inventory: { total: number; warehouses: { id: string; name: string; value: number }[] };
}

// ربح كل عربية لوحدها.
export interface VehicleProfitRow {
  id: string; no: string; date: string; clientName: string;
  vehicleNo?: string | null; trailerNo?: string | null; vehicleLabel?: string | null; driverName?: string | null;
  invoice: { id: string; no: string } | null;
  deal?: { id: string; no: string } | null;
  revenue: number; rent: number; customs: number; loading: number; freight: number; costs: number; profit: number;
  unassigned: number;
}
export interface VehicleProfits {
  vehicles: VehicleProfitRow[];
  totals: { revenue: number; rent: number; customs: number; loading: number; freight: number; costs: number; profit: number };
}
export interface InactiveClient { id: string; name: string; lastActivity: string | null; daysSince: number | null; }
// الأرباح والخسائر = ربح التجارة + ربح الشحن − التسويات النقدية − نصيب أسماء التصفية.
export interface ProfitLoss {
  trade: {
    netSales: number; cost: number; grossProfit: number; sellingCosts: number; discounts: number; expenses: number;
    /** موجب = مكسب، سالب = خسارة */
    stockAdjustments?: number; purchaseReturnsDiff?: number;
    profit: number;
  };
  shipping: { income: number; vehicleCosts: number; expenses: number; profit: number };
  settlement: number; partnerShares: number; netProfit: number;
  /** تسوية حساب بدون خزنة — موجب = مكسب */
  accountAdjustments?: number;
  unpricedAdjustments?: number;
  salesAwaitingPurchase?: number; dealsWithoutRate?: number;
}
export interface WarehouseExpenseRow { id: string; name: string; total: number; categories: { name: string; total: number }[]; }
export interface WarehouseExpenses { total: number; warehouses: WarehouseExpenseRow[]; }
export interface CustodyHolder { id: string; name: string; balance: number; }
export interface CustodyBalances { total: number; holders: CustodyHolder[]; }
export interface ExpenseGroupRow { key: 'WAREHOUSE' | 'EXTERNAL' | 'GOODS'; label: string; total: number; items: { name: string; total: number }[]; }
export interface ExpensesByCategory { total: number; groups: ExpenseGroupRow[]; }
export interface BusiestFor { months: { month: string; total: number; count: number }[]; peak: { month: string; total: number; count: number } | null; }

// أرصدة الحسابات في تاريخ — الأطراف والخزن ووكلاء الدولار والمخزون.
export interface BalanceAccount {
  id: string;
  name: string;
  role: string;
  roles: string[];
  currency: 'EGP' | 'USD';
  /** بعملة الحساب: موجب = عليه، سالب = له */
  balance: number;
  /** بالجنيه — null = حساب دولار بدون أي سعر صرف حتى التاريخ */
  egp: number | null;
  unpricedUsd: number;
  rate: number;
  archived: boolean;
  linkedName: string | null;
  holders?: { id: string; name: string; egp: number | null; balance: number }[];
  unconvertedHolders?: boolean;
}
export interface AccountBalances {
  asOf: string | null;
  accounts: BalanceAccount[];
  treasuries: { id: string; name: string; currency: 'EGP' | 'USD'; balance: number; egp: number | null; rate: number }[];
  agents: { id: string; name: string; balance: number }[];
  /** negativeItems: أصناف رصيدها سالب في المخزن (بيع قبل الشراء) — خارج القيمة */
  inventory: { total: number; warehouses: { id: string; name: string; value: number; negativeItems: number }[] };
  agentRate: number;
}

const range = (from?: string, to?: string) => {
  const p = new URLSearchParams();
  if (from) p.set('from', from);
  if (to) p.set('to', to);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const reportsApi = {
  summary: (from?: string, to?: string) => api.get<ReportSummary>(`/reports/summary${range(from, to)}`),
  shipping: (from?: string, to?: string) => api.get<ShippingSummary>(`/reports/shipping${range(from, to)}`),
  trade: (from?: string, to?: string) => api.get<TradeReport>(`/reports/trade${range(from, to)}`),
  vehicles: (from?: string, to?: string) => api.get<VehicleProfits>(`/reports/vehicles${range(from, to)}`),
  topProducts: (from?: string, to?: string) => api.get<TopProduct[]>(`/reports/top-products${range(from, to)}`),
  topClients: (from?: string, to?: string) => api.get<TopParty[]>(`/reports/top-clients${range(from, to)}`),
  topSuppliers: (from?: string, to?: string) => api.get<TopParty[]>(`/reports/top-suppliers${range(from, to)}`),
  busiest: (from?: string, to?: string) => api.get<Busiest>(`/reports/busiest${range(from, to)}`),
  inactiveClients: (days?: number) => api.get<InactiveClient[]>(`/reports/inactive-clients${days ? `?days=${days}` : ''}`),
  profitLoss: (from?: string, to?: string) => api.get<ProfitLoss>(`/reports/profit-loss${range(from, to)}`),
  warehouseExpenses: (from?: string, to?: string) => api.get<WarehouseExpenses>(`/reports/warehouse-expenses${range(from, to)}`),
  custodyBalances: () => api.get<CustodyBalances>('/reports/custody-balances'),
  accountBalances: (asOf?: string) => api.get<AccountBalances>(`/reports/account-balances${asOf ? `?asOf=${asOf}` : ''}`),
  expensesByCategory: (from?: string, to?: string) => api.get<ExpensesByCategory>(`/reports/expenses-by-category${range(from, to)}`),
  busiestFor: (type: 'client' | 'supplier' | 'product', id: string, from?: string, to?: string) =>
    api.get<BusiestFor>(`/reports/busiest-for?type=${type}&id=${encodeURIComponent(id)}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`),
};
