import { api } from '@/lib/api';
import { toQuery, ListParams } from '@/lib/list-params';
import type { Paginated } from '@/lib/types';
import type { LinkedDoc, Manifest, CreateManifestDto, UpdateManifestDto, VehicleShipping, ShippingGridRow, ShippingExpenseDto, LoadingStatement, LoadingPaymentDto, ShiftPreview, CartonsStatement, CartonsTopupDto } from './dtos';

export const manifestsApi = {
  list: (params: ListParams = {}) => api.get<Paginated<Manifest>>(`/manifests${toQuery(params)}`),
  // الـ API بيرجّع uid الرحلة في id (uid-serializer) — الشاشات بتدوّر على uid
  get: (id: string) => api.get<Manifest>(`/manifests/${id}`).then((m) => (m && {
    ...m,
    driverTrips: m.driverTrips?.map((t) => ({ ...t, uid: t.uid ?? t.id })),
  }) as Manifest),
  nextNo: (clientName: string) => api.get<{ no: string }>(`/manifests/next-no?clientName=${encodeURIComponent(clientName)}`),
  linkedDocs: (clientName: string, manifestId?: string) =>
    api.get<LinkedDoc[]>(`/manifests/linked-docs?clientName=${encodeURIComponent(clientName)}${manifestId ? `&manifestId=${manifestId}` : ''}`),
  create: (dto: CreateManifestDto) => api.post<Manifest>('/manifests', dto),
  update: (id: string, dto: UpdateManifestDto) => api.patch<Manifest>(`/manifests/${id}`, dto),
  remove: (id: string) => api.del<void>(`/manifests/${id}`),
  /** تكاليف الشحن وربح العربية */
  shipping: (id: string) => api.get<VehicleShipping>(`/manifests/${id}/shipping`),
  /** صفحة «الشحن»: جدول العربيات في فترة */
  shippingGrid: (from?: string, to?: string) => {
    const p = new URLSearchParams();
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const s = p.toString();
    return api.get<ShippingGridRow[]>(`/manifests/shipping-grid${s ? `?${s}` : ''}`);
  },
  addShippingExpense: (id: string, dto: ShippingExpenseDto) => api.post<{ id: string }>(`/manifests/${id}/shipping-expense`, dto),
  removeShippingExpense: (txId: string) => api.del<{ ok: boolean }>(`/manifests/shipping-expense/${txId}`),
  /** شفتنة الفاتورة المتوقعة للعربية */
  shiftPreview: (q: { invoiceId?: string; dealId?: string; manifestId?: string; load: number }) => {
    const p = new URLSearchParams({ load: String(q.load) });
    if (q.invoiceId) p.set('invoiceId', q.invoiceId);
    if (q.dealId) p.set('dealId', q.dealId);
    if (q.manifestId) p.set('manifestId', q.manifestId);
    return api.get<ShiftPreview>(`/manifests/shift-preview?${p}`);
  },
  /** تاب «الكراتين» */
  cartons: (from?: string, to?: string) => {
    const p = new URLSearchParams();
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const s = p.toString();
    return api.get<CartonsStatement>(`/manifests/cartons${s ? `?${s}` : ''}`);
  },
  topupCartons: (dto: CartonsTopupDto) => api.post<{ id: string }>('/manifests/cartons/topup', dto),
  removeCartonsTopup: (txId: string) => api.del<{ ok: boolean }>(`/manifests/cartons/topup/${txId}`),
  /** تاب «العمالة» */
  loading: (from?: string, to?: string) => {
    const p = new URLSearchParams();
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const s = p.toString();
    return api.get<LoadingStatement>(`/manifests/loading${s ? `?${s}` : ''}`);
  },
  payLoading: (dto: LoadingPaymentDto) => api.post<{ id: string }>('/manifests/loading/pay', dto),
  removeLoadingPayment: (txId: string) => api.del<{ ok: boolean }>(`/manifests/loading/pay/${txId}`),
  /** ربط/فك بند شحن من فاتورة العربية بالعربية */
  assignCharge: (id: string, chargeId: string, assign: boolean) =>
    api.patch<{ ok: boolean }>(`/manifests/${id}/charges/${chargeId}`, { assign }),
};
