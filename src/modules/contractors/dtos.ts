export interface Contractor {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  trips: number;
  /** موجب = له، سالب = عليه */
  due: number;
}

export interface ContractorLoad {
  qty: number;
  amount: number;
  invoice: { id: string; no: string } | null;
  product: { id: string; name: string; unit: string | null } | null;
}

export interface ContractorRow {
  id: string;
  date: string;
  type: string;
  debit: number;
  credit: number;
  note: string | null;
  treasury: { id: string; name: string } | null;
  contractorTrip: { id: string; name: string; cartons: number; amount: number; note: string | null; loads: ContractorLoad[] } | null;
  balance: number;
}

export interface ContractorStatement {
  contractor: { id: string; name: string; phone: string | null; note: string | null };
  due: number;
  opening: number;
  closing: number;
  totals: { freight: number; paid: number; trips: number };
  rows: ContractorRow[];
}

/** سطر (فاتورة شراء، صنف) في اختيار الحمولة — زي «اختيار الأصناف» في التصفية */
export interface LoadableLine {
  invoiceId: string;
  invoiceNo: string;
  date: string;
  supplierName: string;
  buyer: string | null;
  productId: string;
  productName: string;
  unit: string | null;
  qty: number;
  loaded: number;
  remaining: number;
}

export interface ContractorLoadDto { invoiceId: string; productId: string; qty: number }
export interface ContractorDto { name: string; phone?: string; note?: string }
export interface ContractorTripDto { date: string; name: string; amount: number; loads: ContractorLoadDto[]; note?: string }
export interface PayContractorDto { date: string; amount: number; treasuryId: string; note?: string }
export interface StatementQuery { from?: string; to?: string }
