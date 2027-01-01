import { api, http } from '@/lib/api';
import type { Direction, GroupMessage, GroupSettings, Learned, LinkStatus, ReadingInput, RecordType, Summary, WaGroup, WaRule } from './dtos';

const quiet = { silent: true };
export const waGroupsApi = {
  link: () => api.get<LinkStatus>('/wa-groups/link'),
  /** برقم: كود يُكتب على الموبايل. بدونه: كود يُصوَّر */
  startLink: (phone?: string) => api.post('/wa-groups/link', { phone }, quiet),
  cancelLink: () => api.post('/wa-groups/link/cancel', undefined, quiet),
  // الفصل ينتظر رد واتساب
  unlink: () => http.delete('/wa-groups/link', { timeout: 60_000 }),
  sync: () => api.post('/wa-groups/sync', undefined, quiet),
  groups: () => api.get<WaGroup[]>('/wa-groups/groups'),
  add: (name: string) => api.post('/wa-groups/groups', { name }, quiet),
  remove: (id: string) => api.del(`/wa-groups/groups/${id}`, quiet),
  update: (id: string, dto: GroupSettings) => api.patch(`/wa-groups/groups/${id}`, dto),
  summary: (id: string, from: string, to: string) => api.get<Summary>(`/wa-groups/groups/${id}/summary?from=${from}&to=${to}`),
  messages: (id: string, show: string, before: string) => api.get<{ hasMore: boolean; data: GroupMessage[] }>(`/wa-groups/groups/${id}/messages?${new URLSearchParams({ ...(show && { show }), ...(before && { before }) })}`),
  message: (id: string) => api.get<GroupMessage>(`/wa-groups/messages/${id}`),
  media: (id: string) => http.get<Blob>(`/wa-groups/messages/${id}/media`, { responseType: 'blob', timeout: 90_000 }).then((r) => r.data),
  suggest: (id: string, dto: ReadingInput) => api.post<Learned[]>(`/wa-groups/messages/${id}/suggest`, dto, quiet),
  save: (id: string, dto: ReadingInput & { learn: string[] }) => api.put<{ learned: string[]; updated: number }>(`/wa-groups/messages/${id}/reading`, dto, quiet),
  record: (id: string, dto: { direction: Direction; type: RecordType; uids?: string[]; always?: boolean }) => api.post(`/wa-groups/messages/${id}/record`, dto, quiet),
  unrecord: (id: string) => api.del(`/wa-groups/messages/${id}/record`),
  rules: (id: string) => api.get<WaRule[]>(`/wa-groups/groups/${id}/rules`),
  addNote: (id: string, text: string) => api.post(`/wa-groups/groups/${id}/rules`, { text }),
  forget: (id: string, rule: string) => api.del(`/wa-groups/groups/${id}/rules/${rule}`),
  reread: (id: string) => api.post<{ count: number }>(`/wa-groups/groups/${id}/reread`, undefined, quiet),
};
