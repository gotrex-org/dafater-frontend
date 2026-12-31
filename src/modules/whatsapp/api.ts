import { api, http } from '@/lib/api';
import type { MessageFilters, MessagesPage, MessageStatus, SectionDto, SenderDto, WhatsAppCounts, WhatsAppSection, WhatsAppSender } from './dtos';

export const whatsappApi = {
  status: () => api.get<{ configured: boolean }>('/whatsapp/status'),
  counts: () => api.get<WhatsAppCounts>('/whatsapp/counts'),
  messages: (f: MessageFilters, before?: string) => {
    const p = new URLSearchParams();
    if (f.status) p.set('status', f.status);
    if (f.senderId) p.set('senderId', f.senderId);
    if (f.sectionId) p.set('sectionId', f.sectionId);
    if (f.from) p.set('from', f.from);
    if (f.to) p.set('to', f.to);
    if (f.blocked) p.set('blocked', 'true');
    if (before) p.set('before', before);
    return api.get<MessagesPage>(`/whatsapp/messages?${p}`);
  },
  setStatus: (id: string, status: MessageStatus) => api.patch(`/whatsapp/messages/${id}/status`, { status }, { silent: true }),
  setSection: (id: string, sectionId: string) => api.patch(`/whatsapp/messages/${id}/section`, { sectionId }, { silent: true }),
  // الملف لا يُفتح إلا بتسجيل الدخول، فيُطلب هنا وليس برابط مباشر
  media: (id: string) => http.get<Blob>(`/whatsapp/messages/${id}/media`, { responseType: 'blob', timeout: 90_000 }).then((r) => r.data),
  retryMedia: (id: string) => api.post(`/whatsapp/messages/${id}/media/retry`, undefined, { silent: true }),
  sections: () => api.get<WhatsAppSection[]>('/whatsapp/sections'),
  createSection: (dto: SectionDto) => api.post('/whatsapp/sections', dto),
  updateSection: (id: string, dto: SectionDto) => api.patch(`/whatsapp/sections/${id}`, dto),
  senders: () => api.get<WhatsAppSender[]>('/whatsapp/senders'),
  createSender: (dto: SenderDto) => api.post<WhatsAppSender>('/whatsapp/senders', dto),
  updateSender: (id: string, dto: SenderDto) => api.patch<WhatsAppSender>(`/whatsapp/senders/${id}`, dto),
};
