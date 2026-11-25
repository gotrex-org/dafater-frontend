import { api } from '@/lib/api';
import type { Adjustment, CreateAdjustmentDto, TransferStockDto } from './dtos';
import type { Paginated } from '@/lib/types';

export const adjustmentsApi = {
  list: (warehouseId?: string) =>
    api.get<Paginated<Adjustment>>(`/adjustments${warehouseId ? `?warehouseId=${warehouseId}&all=true` : '?all=true'}`),
  create: (dto: CreateAdjustmentDto) => api.post<Adjustment>('/adjustments', dto),
  transfer: (dto: TransferStockDto) => api.post<{ ok: boolean; items: number }>('/adjustments/transfer', dto),
  remove: (id: string) => api.del<{ ok: boolean; deleted: number }>(`/adjustments/${id}`),
};
