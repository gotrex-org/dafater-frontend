import { api } from '@/lib/api';
import { toQuery, type ListParams } from '@/lib/list-params';
import type { Paginated } from '@/lib/types';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  url: string | null;
  createdAt: string;
  readAt: string | null;
}
export type NotificationStatus = '' | 'unread' | 'read';

const silent = { silent: true };

export const notificationsApi = {
  list: (params: ListParams & { status?: NotificationStatus }) =>
    api.get<Paginated<AppNotification>>(`/notifications${toQuery({ ...params, status: params.status || undefined } as ListParams)}`),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count'),
  setRead: (id: string, read: boolean) => api.post<void>(`/notifications/${id}/${read ? 'read' : 'unread'}`, {}, silent),
  readAll: () => api.post<void>('/notifications/read-all', {}, silent),
};
