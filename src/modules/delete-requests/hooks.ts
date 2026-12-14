'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteRequestsApi, type DeleteMode } from './api';

export function useDeleteRequests(enabled = true) {
  return useQuery({ queryKey: ['delete-requests'], queryFn: deleteRequestsApi.list, enabled, refetchInterval: enabled ? 60_000 : false });
}

// الموافقة بتحذف فعلاً — أي شاشة ممكن تكون عرضت العنصر، فبنحدّث كل البيانات.
export function useDecideDelete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, mode }: { id: string; approve: boolean; mode?: DeleteMode }) =>
      approve ? deleteRequestsApi.approve(id, mode) : deleteRequestsApi.reject(id),
    onSuccess: () => qc.invalidateQueries(),
    onError: (e: any) => { if (e?.status === 404) qc.invalidateQueries({ queryKey: ['delete-requests'] }); },
  });
}
