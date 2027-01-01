'use client';

import { useEffect, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { whatsappApi } from './api';
import type { MessageFilters, MessageStatus, SectionDto, SenderDto } from './dtos';

const ALL = ['whatsapp'] as const;
const REFRESH_MS = 30_000;

export const useWhatsAppStatus = () => useQuery({ queryKey: [...ALL, 'status'], queryFn: whatsappApi.status });
export const useWhatsAppCounts = () =>
  useQuery({ queryKey: [...ALL, 'counts'], queryFn: whatsappApi.counts, refetchInterval: REFRESH_MS, refetchOnWindowFocus: true });
export const useWhatsAppSenders = () => useQuery({ queryKey: [...ALL, 'senders'], queryFn: whatsappApi.senders });
export const useWhatsAppSections = () => useQuery({ queryKey: [...ALL, 'sections'], queryFn: whatsappApi.sections });

/** كل صفحة أقدم من التي قبلها، والرسائل داخل الصفحة من الأقدم إلى الأحدث. */
export function useWhatsAppMessages(filters: MessageFilters) {
  return useInfiniteQuery({
    queryKey: [...ALL, 'messages', filters],
    queryFn: ({ pageParam }) => whatsappApi.messages(filters, pageParam || undefined),
    initialPageParam: '',
    getNextPageParam: (last) => (last.hasMore ? last.data[0]?.id : undefined),
    // ملف ينزل الآن: يظهر خلال ثوانٍ
    refetchInterval: (q) => (q.state.data?.pages.some((p) => p.data.some((m) => m.mediaStatus === 'PENDING' && !m.mediaAttempts)) ? 4_000 : REFRESH_MS),
    refetchOnWindowFocus: true,
  });
}

/** محتوى الملف كرابط داخل المتصفح. يُطلب مرة واحدة عند الحاجة. */
export function useMediaUrl(id: string, enabled: boolean, load: (id: string) => Promise<Blob> = whatsappApi.media) {
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['whatsapp-media', id], queryFn: () => load(id), enabled, staleTime: Infinity, gcTime: 5 * 60_000, retry: 1,
  });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!data) return;
    const u = URL.createObjectURL(data);
    setUrl(u);
    return () => { URL.revokeObjectURL(u); setUrl(undefined); };
  }, [data]);
  return { url, isError, isFetching, refetch };
}

function useWhatsAppMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ALL }) });
}

export const useSetMessageStatus = () =>
  useWhatsAppMutation(({ id, status }: { id: string; status: MessageStatus }) => whatsappApi.setStatus(id, status));
export const useSetMessageSection = () =>
  useWhatsAppMutation(({ id, sectionId }: { id: string; sectionId: string }) => whatsappApi.setSection(id, sectionId));
export const useSaveSection = () =>
  useWhatsAppMutation(({ id, dto }: { id?: string; dto: SectionDto }) => (id ? whatsappApi.updateSection(id, dto) : whatsappApi.createSection(dto)));
export const useRetryMedia = () => useWhatsAppMutation((id: string) => whatsappApi.retryMedia(id));
export const useSaveSender = () =>
  useWhatsAppMutation(({ id, dto }: { id?: string; dto: SenderDto }) => (id ? whatsappApi.updateSender(id, dto) : whatsappApi.createSender(dto)));
