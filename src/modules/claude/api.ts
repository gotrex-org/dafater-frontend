import { api } from '@/lib/api';
import type { ApproveDto, EntryState, PreparedEntry } from './dtos';

export const claudeApi = {
  entry: (id: string) => api.get<PreparedEntry>(`/claude-entries/${id}`),
  confirm: (id: string) => api.post<{ state: EntryState }>(`/claude-entries/${id}/confirm`, {}, { silent: true }),
  cancel: (id: string) => api.post<{ state: EntryState }>(`/claude-entries/${id}/cancel`, {}, { silent: true }),
  approve: (dto: ApproveDto) => api.post<{ redirect: string }>('/mcp/oauth/approve', dto, { silent: true }),
};
