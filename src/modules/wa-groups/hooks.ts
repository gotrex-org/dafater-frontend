'use client';

import { useEffect, useRef } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { waGroupsApi } from './api';
import type { ReadingInput } from './dtos';

const ALL = ['wa-groups'] as const;
const LINK = ['wa-groups-link'] as const;

/** حالة الربط والقراءة. عند انتهاء التحديث أو القراءة تتحدث الشاشة كلها. */
export function useLink() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: LINK, queryFn: waGroupsApi.link, refetchOnWindowFocus: true,
    refetchInterval: (s) => (s.state.data && (s.state.data.phase !== 'idle' || s.state.data.reading) ? 2_000 : 30_000),
  });
  const busy = !!q.data && (q.data.phase !== 'idle' || q.data.reading);
  const mark = q.data ? `${busy}|${q.data.lastSyncAt}|${q.data.linked}|${q.data.waiting}` : '';
  const seen = useRef('');
  useEffect(() => {
    if (seen.current && mark !== seen.current) qc.invalidateQueries({ queryKey: ALL });
    if (mark) seen.current = mark;
  }, [mark, qc]);
  return { ...q, busy };
}

export const useGroups = () => useQuery({ queryKey: [...ALL, 'groups'], queryFn: waGroupsApi.groups });
export const useSummary = (id: string, from: string, to: string) =>
  useQuery({ queryKey: [...ALL, 'summary', id, from, to], queryFn: () => waGroupsApi.summary(id, from, to), enabled: !!from && !!to && from <= to });
export const useGroupMessages = (id: string, show: string) => useInfiniteQuery({
  queryKey: [...ALL, 'messages', id, show], queryFn: ({ pageParam }) => waGroupsApi.messages(id, show, pageParam), initialPageParam: '',
  getNextPageParam: (last) => (last.hasMore ? last.data[0]?.id : undefined),
});
export const useGroupMessage = (id: string) => useQuery({ queryKey: [...ALL, 'message', id], queryFn: () => waGroupsApi.message(id) });
export const useRules = (id: string) => useQuery({ queryKey: [...ALL, 'rules', id], queryFn: () => waGroupsApi.rules(id) });
export const useSuggest = (id: string, dto: ReadingInput | null) => useQuery({
  queryKey: ['wa-suggest', id, dto], queryFn: () => waGroupsApi.suggest(id, dto!), enabled: !!dto, retry: false, gcTime: 0, placeholderData: (old) => old,
});

/** أي تغيير يحدّث الشاشة والربط معاً. */
export function useWaAction<V = void, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ALL }), qc.invalidateQueries({ queryKey: LINK })]),
  });
}
