export type Currency = 'EGP' | 'USD';

export interface TreasuryAccount {
  id: string;
  name: string;
  currency: Currency;
  opening: number;
  balance?: number;
}

export interface TreasuryMovement {
  id: string;
  date: string;
  type: string;
  note?: string | null;
  debit: number;
  credit: number;
  cashIn: number;
  cashOut: number;
  cashIn2: number;
  cashOut2: number;
  /** نشاط الحركة: تجارة / شحن / مشترك */
  activity?: import('@/lib/activity').Activity;
  shippingPct?: number | null;
  invoiceId?: string | null;
  dealId?: string | null;
  party?: { id?: string; name: string } | null;
  treasury?: { id: string; name: string; currency: string } | null;
  treasury2?: { id: string; name: string; currency: string } | null;
  createdBy?: { name: string } | null; // the user who recorded this movement
  createdAt?: string; // وقت الإدخال — الحركات مترتبة بيه
  // Running balance as of this row — only computed when filtered to a single treasury.
  balance?: number;
}

export interface ExpenseByCategory {
  categoryId: string | null;
  category: string;
  total: number;
}

export interface TreasuryDto {
  name: string;
  currency?: Currency;
  opening?: number;
}
