'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { closingApi } from './api';

const KEY = ['treasury-closings'] as const;

export const useClosingStatus = () =>
  useQuery({ queryKey: [...KEY, 'status'], queryFn: closingApi.status, refetchInterval: 20_000, refetchOnWindowFocus: true, refetchOnMount: 'always' });

export const useClosingHistory = (params: { treasuryId: string; page: number; pageSize: number }) =>
  useQuery({ queryKey: [...KEY, 'history', params], queryFn: () => closingApi.history(params), placeholderData: (prev) => prev });

export function useCloseTreasury() {
  const qc = useQueryClient();
  // حتى عند الرفض: الأرقام تغيّرت ويجب أن تظهر الجديدة
  return useMutation({ mutationFn: closingApi.close, onSettled: () => qc.invalidateQueries({ queryKey: KEY }) });
}
