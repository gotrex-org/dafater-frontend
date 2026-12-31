import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { claudeApi } from './api';

const key = (id: string) => ['claude-entry', id];

export const usePreparedEntry = (id: string, enabled: boolean) =>
  useQuery({ queryKey: key(id), queryFn: () => claudeApi.entry(id), enabled, retry: false, staleTime: 0 });

/** «تم» أو «إلغاء». بعد أي نتيجة تُقرأ الحالة من السيرفر، فقد تكون أُكدت من جهاز آخر. */
export function useDecideEntry(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: 'confirm' | 'cancel') => claudeApi[action](id),
    onSettled: () => qc.invalidateQueries({ queryKey: key(id) }),
  });
}

export const useApproveConnect = () => useMutation({ mutationFn: claudeApi.approve });
