import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useDrafts } from '@/lib/drafts';
import { getDailyTasks, tasksCount } from './api';

const KEY = 'daily-tasks';

/** المهام المعلقة للمستخدم. استعلام واحد مشترك بين اللوحة والعداد. */
export function useDailyTasks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [KEY, user?.id],
    queryFn: getDailyTasks,
    enabled: !!user?.seesTasks,
    staleTime: 0,
    refetchInterval: 2 * 60_000, // شغل باقي المستخدمين
    retry: false,
  });
}

/** عدد ما تعرضه اللوحة: المهام والمسودات */
export function usePendingCount() {
  const { user } = useAuth();
  const { data } = useDailyTasks();
  return (data ? tasksCount(data) : 0) + useDrafts(user?.id).length;
}

/** أي حفظ ناجح من هذه الصفحة يحدّث العداد، لأن المهمة قد تكون انتهت به. */
export function useRefreshTasksOnSave() {
  const qc = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = qc.getMutationCache().subscribe((e) => {
      if (e.type !== 'updated' || e.action.type !== 'success') return;
      clearTimeout(timer);
      timer = setTimeout(() => qc.invalidateQueries({ queryKey: [KEY] }), 500);
    });
    return () => { off(); clearTimeout(timer); };
  }, [qc]);
}
