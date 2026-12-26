'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contractorsApi } from './api';
import type { ContractorDto, ContractorTripDto, PayContractorDto, StatementQuery } from './dtos';

const KEY = 'contractors';

export function useContractors() {
  return useQuery({ queryKey: [KEY, 'list'], queryFn: () => contractorsApi.list() });
}

/** فواتير الشراء المتاحة للتحميل على نقلة (بالبحث). */
export function useLoadable(search: string, from?: string, to?: string) {
  const s = search.trim();
  return useQuery({ queryKey: [KEY, 'loadable', s, from, to], queryFn: () => contractorsApi.loadable({ search: s, from, to }), enabled: s.length > 0 });
}

export function useContractorStatement(id: string | null, q: StatementQuery = {}) {
  return useQuery({ queryKey: [KEY, 'statement', id, q], queryFn: () => contractorsApi.statement(id!, q), enabled: !!id });
}

/** النقلات والدفعات بتمسّ حساب المقاول والخزنة والمصاريف والأرباح. */
function useInvalidating<T, R = unknown>(fn: (arg: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const k of [KEY, 'parties', 'treasury', 'reports', 'dashboard']) qc.invalidateQueries({ queryKey: [k] });
    },
  });
}

export const useCreateContractor = () => useInvalidating((dto: ContractorDto) => contractorsApi.create(dto));
export const useUpdateContractor = () =>
  useInvalidating(({ id, dto }: { id: string; dto: Partial<ContractorDto> }) => contractorsApi.update(id, dto));
export const useDeleteContractor = () => useInvalidating((id: string) => contractorsApi.remove(id));
export const useAddContractorTrip = () =>
  useInvalidating(({ id, dto }: { id: string; dto: ContractorTripDto }) => contractorsApi.addTrip(id, dto));
export const useUpdateContractorTrip = () =>
  useInvalidating(({ id, dto }: { id: string; dto: Partial<ContractorTripDto> }) => contractorsApi.updateTrip(id, dto));
export const useDeleteContractorTrip = () => useInvalidating((id: string) => contractorsApi.removeTrip(id));
export const usePayContractor = () =>
  useInvalidating(({ id, dto }: { id: string; dto: PayContractorDto }) => contractorsApi.pay(id, dto));
export const useDeleteContractorPayment = () => useInvalidating((id: string) => contractorsApi.removePayment(id));
