export type EntryState = 'pending' | 'posting' | 'posted' | 'cancelled' | 'expired';

/** حركة جهّزها Claude، بأسماء من قاعدة البيانات. */
export interface PreparedEntry {
  id: string;
  state: EntryState;
  title: string;
  direction: 'in' | 'out' | 'move';
  amount: number;
  currency: 'EGP' | 'USD';
  exchange: { rate: number; amount: number; currency: 'EGP' | 'USD' } | null;
  date: string;
  target: string | null;
  account: string | null;
  treasury: string | null;
  toTreasury: string | null;
  warehouse: string | null;
  category: string | null;
  note: string | null;
}

export interface ApproveDto {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state?: string;
}
