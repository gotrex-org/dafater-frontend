import { api } from '@/lib/api';

export interface DeleteRequest {
  id: string;
  path: string;
  entity: string;
  summary: string | null;
  requestedBy: string | null;
  createdAt: string;
}

export type DeleteMode = 'cascade' | 'archive';

export const deleteRequestsApi = {
  list: () => api.get<DeleteRequest[]>('/delete-requests'),
  approve: (id: string, mode?: DeleteMode) => api.post<{ ok: true }>(`/delete-requests/${id}/approve`, mode ? { mode } : {}, { quietConflict: true }),
  reject: (id: string) => api.post<{ ok: true }>(`/delete-requests/${id}/reject`),
};
