'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListParams } from '@/lib/list-params';
import { manifestsApi } from './api';
import type { CartonsTopupDto, CreateManifestDto, LoadingPaymentDto, ShippingExpenseDto, UpdateManifestDto } from './dtos';

export const manifestKeys = {
  all: ['manifests'] as const,
  list: (params: ListParams) => ['manifests', 'list', params] as const,
};

export function useManifests(params: ListParams = {}) {
  return useQuery({ queryKey: manifestKeys.list(params), queryFn: () => manifestsApi.list(params) });
}

export function useManifest(id: string | null) {
  return useQuery({
    queryKey: ['manifests', 'one', id],
    queryFn: () => manifestsApi.get(id as string),
    enabled: !!id,
  });
}

/** فواتير العميل المربوطة بعربية أو رحلة أخرى: مكان الربط لكل مستند، بمفتاح 'inv:uid' أو 'deal:uid'. */
export function useLinkedDocs(clientName: string, manifestId?: string, enabled = true) {
  const name = clientName.trim();
  const q = useQuery({
    queryKey: ['manifests', 'linked-docs', name, manifestId ?? ''],
    queryFn: () => manifestsApi.linkedDocs(name, manifestId),
    enabled: enabled && !!name,
  });
  return { ...q, by: new Map((q.data ?? []).map((d) => [`${d.type === 'deal' ? 'deal' : 'inv'}:${d.docId}`, d.by])) };
}

/** ربط الكشف بفاتورة أو فكّه بيغيّر ربح العربية وتقرير الشحن — فالتقارير والفواتير بتتحدّث معاه. */
function invalidateLinked(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: manifestKeys.all });
  qc.invalidateQueries({ queryKey: ['invoices'] });
  qc.invalidateQueries({ queryKey: ['reports'] });
  // رحلة السائق بتتربط بفاتورة الكشف تلقائياً من الـ API
  qc.invalidateQueries({ queryKey: ['driver-trips'] });
  qc.invalidateQueries({ queryKey: ['deals'] });
  // تغيير العميل بينقل العطلة وفرق الوزن ومصاريف العربية لحساب العميل الجديد
  qc.invalidateQueries({ queryKey: ['parties'] });
  qc.invalidateQueries({ queryKey: ['transactions'] });
  qc.invalidateQueries({ queryKey: ['dashboard'] });
}

export function useCreateManifest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateManifestDto) => manifestsApi.create(dto),
    onSuccess: () => invalidateLinked(qc),
  });
}

export function useUpdateManifest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateManifestDto }) => manifestsApi.update(id, dto),
    onSuccess: () => invalidateLinked(qc),
  });
}

export function useDeleteManifest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => manifestsApi.remove(id),
    onSuccess: () => invalidateLinked(qc),
  });
}

/** تكاليف الشحن وربح العربية — بتتحدّث مع أي حركة تخليص/مصروف (مفتاح manifests). */
export function useVehicleShipping(id: string | null) {
  return useQuery({
    queryKey: ['manifests', 'shipping', id],
    queryFn: () => manifestsApi.shipping(id as string),
    enabled: !!id,
  });
}

export function useAssignCharge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, chargeId, assign }: { id: string; chargeId: string; assign: boolean }) =>
      manifestsApi.assignCharge(id, chargeId, assign),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: manifestKeys.all });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

/** صفحة «الشحن» */
export function useShippingGrid(from?: string, to?: string) {
  return useQuery({ queryKey: ['manifests', 'shipping-grid', from ?? '', to ?? ''], queryFn: () => manifestsApi.shippingGrid(from, to) });
}

export function useAddShippingExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: ShippingExpenseDto }) => manifestsApi.addShippingExpense(id, dto),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}

export function useRemoveShippingExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (txId: string) => manifestsApi.removeShippingExpense(txId),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}

/** تاب «العمالة» في صفحة الشحن. */
export function useLoadingStatement(from?: string, to?: string) {
  return useQuery({ queryKey: ['manifests', 'loading', from ?? '', to ?? ''], queryFn: () => manifestsApi.loading(from, to) });
}

/** شفتنة الفاتورة المتوقعة للعربية — بيتحسب في الـ API بنفس قاعدة الحفظ. */
export function useShiftPreview(q: { invoiceId?: string; dealId?: string; manifestId?: string; load: number }) {
  return useQuery({
    queryKey: ['manifests', 'shift-preview', q.invoiceId ?? '', q.dealId ?? '', q.manifestId ?? '', q.load],
    queryFn: () => manifestsApi.shiftPreview(q),
  });
}

/** تاب «الكراتين» في صفحة الشحن. */
export function useCartonsStatement(from?: string, to?: string) {
  return useQuery({ queryKey: ['manifests', 'cartons', from ?? '', to ?? ''], queryFn: () => manifestsApi.cartons(from, to) });
}

export function useTopupCartons() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: CartonsTopupDto) => manifestsApi.topupCartons(dto),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}

export function useRemoveCartonsTopup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (txId: string) => manifestsApi.removeCartonsTopup(txId),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}

export function usePayLoading() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: LoadingPaymentDto) => manifestsApi.payLoading(dto),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}

export function useRemoveLoadingPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (txId: string) => manifestsApi.removeLoadingPayment(txId),
    onSuccess: () => { invalidateLinked(qc); qc.invalidateQueries({ queryKey: ['treasury'] }); },
  });
}
