import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adjustmentsApi } from './api';
import { warehouseKeys } from '../warehouses/hooks';
import type { CreateAdjustmentDto, TransferStockDto } from './dtos';

const KEY = (whId?: string) => ['adjustments', whId ?? ''];

export function useAdjustments(warehouseId?: string) {
  return useQuery({
    queryKey: KEY(warehouseId),
    queryFn: () => adjustmentsApi.list(warehouseId),
    enabled: !!warehouseId,
  });
}

export function useCreateAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateAdjustmentDto) => adjustmentsApi.create(dto),
    onSuccess: (_, dto) => {
      qc.invalidateQueries({ queryKey: KEY(dto.warehouseId) });
      qc.invalidateQueries({ queryKey: warehouseKeys.stock(dto.warehouseId) });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useTransferStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: TransferStockDto) => adjustmentsApi.transfer(dto),
    onSuccess: () => {
      // both warehouses' stock changed
      qc.invalidateQueries({ queryKey: warehouseKeys.all });
      qc.invalidateQueries({ queryKey: ['adjustments'] });
    },
  });
}

// الحذف ممكن يشيل سطر التحويل في المخزن التاني كمان، فبنحدّث كل المخازن وحركات
// الأصناف — مش المخزن المفتوح بس، وإلا الشاشات التانية كانت بتفضل عارضة التسوية.
// وبنحدّث حتى لو فشل (مثلاً اتحذفت من قبل) عشان السجل يرجع للحقيقة.
export function useDeleteAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adjustmentsApi.remove(id),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['adjustments'] });
      qc.invalidateQueries({ queryKey: warehouseKeys.all });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
