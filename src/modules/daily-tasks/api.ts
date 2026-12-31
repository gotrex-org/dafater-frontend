import { api } from '@/lib/api';

interface Approval {
  type: 'invoice-edit' | 'delete' | 'settlement-item' | 'settlement-vehicle';
  id: string;
  createdAt: string;
  by: string | null;
  title: string;
  detail: string | null;
  /** نوع العنصر في طلب الحذف */
  entity?: string;
  partnerId?: string;
}

/** قسم غير موجود = لا صلاحية للمستخدم عليه */
export interface DailyTasks {
  manifests?: { id: string; no: string; date: string; clientName: string; vehicle: string | null }[];
  pendingInvoices?: { id: string; no: string; date: string; partyName: string }[];
  approvals?: Approval[];
  lateClients?: { id: string; name: string; currency: 'EGP' | 'USD'; balance: number; lastCollection: string | null; days: number | null }[];
  lateAfterDays: number;
}

export const getDailyTasks = () => api.get<DailyTasks>('/daily-tasks');

export const tasksCount = (t: DailyTasks) =>
  (t.manifests?.length ?? 0) + (t.pendingInvoices?.length ?? 0) + (t.approvals?.length ?? 0) + (t.lateClients?.length ?? 0);
