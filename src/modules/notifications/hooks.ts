'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi, type NotificationStatus } from './api';

export const notificationKeys = { all: ['notifications'] as const };
const REFRESH_MS = 30_000;

export function useUnreadCount() {
  return useQuery({
    queryKey: [...notificationKeys.all, 'unread-count'],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useNotifications(params: { page: number; pageSize: number; status?: NotificationStatus }) {
  return useQuery({
    queryKey: [...notificationKeys.all, 'list', params],
    queryFn: () => notificationsApi.list(params),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
    placeholderData: (prev) => prev,
  });
}

function useNotificationMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all }) });
}

export const useSetRead = () =>
  useNotificationMutation(({ id, read }: { id: string; read: boolean }) => notificationsApi.setRead(id, read));
export const useReadAll = () => useNotificationMutation((_: void) => notificationsApi.readAll());
