import { api } from '@/lib/api';
import { toQuery } from '@/lib/list-params';
import type { Paginated } from '@/lib/types';

export interface ClosingChange {
  /** old = تغيير على حركة سُجلت قبل آخر تقفيل، backdated = حركة جديدة بتاريخ قديم */
  kind: 'new' | 'old' | 'backdated';
  at: string;
  date: string;
  delta: number;
  text: string;
  actor: string | null;
}
export interface ClosingStatus {
  treasuryId: string;
  name: string;
  currency: 'EGP' | 'USD';
  balance: number;
  /** بصمة الأرقام المعروضة، تُرسل مع التأكيد */
  seen: string;
  last: { system: number; actual: number; note: string | null; createdAt: string } | null;
  cashIn: number;
  cashOut: number;
  oldEffect: number;
  otherEffect: number;
  changes: ClosingChange[];
}
export interface Closing {
  id: string;
  system: number;
  actual: number;
  oldChanges: number;
  note: string | null;
  createdAt: string;
}

export const closingApi = {
  status: () => api.get<ClosingStatus[]>('/treasury-closings/status'),
  history: (params: { treasuryId: string; page: number; pageSize: number }) =>
    api.get<Paginated<Closing>>(`/treasury-closings${toQuery(params)}`),
  close: (dto: { treasuryId: string; actual: number; seen: string; note?: string }) =>
    api.post<Closing>('/treasury-closings', dto, { quietConflict: true, silent: true }),
};
