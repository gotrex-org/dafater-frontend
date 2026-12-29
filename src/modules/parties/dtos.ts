/** CLEARANCE = مخلّص جمركي — طرف بحساب جاري زي المورد */
export type PartyRole = 'CLIENT' | 'SUPPLIER' | 'AGENT' | 'PERSON' | 'CLEARANCE' | 'PARTNER' | 'CONTRACTOR' | 'LOADING' | 'CARTONS';
export type PartyType = 'INVOICE' | 'LEDGER';

export interface LinkedPartyRef {
  id: string;
  uid: string;
  name: string;
  role: PartyRole;
}

export interface Party {
  id: string;
  name: string;
  role: PartyRole;
  type?: PartyType | null;
  currency?: 'EGP' | 'USD';
  phone?: string | null;
  opening: number;
  hidden: boolean;
  balance?: number;
  lastActivity?: string | null;
  avgExchangeRate?: number; // weighted-avg EGP-per-USD for a USD party (0 if none)
  linkedParty?: LinkedPartyRef | null;
  linkedFrom?: LinkedPartyRef | null;
}

export interface CreatePartyDto {
  name: string;
  role: PartyRole;
  type?: PartyType;
  currency?: 'EGP' | 'USD';
  phone?: string;
  opening?: number;
}

export type UpdatePartyDto = Partial<CreatePartyDto> & { hidden?: boolean };

export interface LedgerRow {
  id: string;
  date: string;
  type: string;
  note?: string | null;
  clientNote?: string | null; // البيان اللي العميل بيشوفه في بوابته (بدل "استلام نقدية")
  docNo?: number | null; // ترقيم مستندات الطرف ورا بعض — المعروض للعميل
  debit: number;
  credit: number;
  balance: number;
  // طرف دولاري: قيمة السطر بالجنيه من دورة الدولار (FIFO على دفعات الوكيل).
  egp?: number | null;
  egpBalance?: number;
  usdUnpriced?: number;
  fxRate?: number;
  partyRole?: PartyRole | null;
  partyName?: string | null;
  invoiceUid?: string | null;
  dealUid?: string | null;
  /** المرتجع اللي الحركة عليه (سطر المرتجع أو الاسترداد النقدي بتاعه) */
  returnUid?: string | null;
  /** سطر المرتجع نفسه — بيظهر «فاتورة مرتجع» بأصنافه */
  isReturnDoc?: boolean;
  manifestDate?: string | null;
  manifestNo?: string | null;
  manifestArrived?: boolean;
  invoiceItems?: { name: string; qty: number; price: number }[] | null;
  /** بنود الشحن على الفاتورة — سطر «بنود شحن» في الكشف بيعرضها هي بس */
  invoiceCharges?: { name: string; qty?: number; price?: number; amount: number }[] | null;
}

export interface LedgerStatement {
  party: Party;
  linkedParty?: LinkedPartyRef | null;
  opening: number;
  rows: LedgerRow[];
  balance: number;
  openingEgp?: number;
  balanceEgp?: number;
  lastRate?: number;
}
